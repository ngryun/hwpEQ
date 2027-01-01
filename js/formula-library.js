(() => {
  const tex = String.raw;
  const catalog = [
    ['초등 수학', '분모가 다른 분수의 덧셈', tex`\frac{1}{2}+\frac{1}{3}=\frac{5}{6}`, '이분의 일 통분'],
    ['초등 수학', '분수의 곱셈', tex`\frac{2}{3}\times\frac{3}{5}=\frac{2}{5}`, '약분'],
    ['초등 수학', '소수의 나눗셈', tex`4.8\div 0.6=8`],
    ['초등 수학', '삼각형의 넓이', tex`\frac{\text{밑변}\times\text{높이}}{2}`, '도형 면적'],
    ['초등 수학', '사다리꼴의 넓이', tex`\frac{(\text{윗변}+\text{밑변})\times\text{높이}}{2}`, '도형 면적'],
    ['초등 수학', '직육면체의 부피', tex`\text{가로}\times\text{세로}\times\text{높이}`, '도형'],
    ['초등 수학', '비율과 백분율', tex`\frac{3}{4}\times 100\%=75\%`, '퍼센트 비와 비율'],

    ['중등 수학', '일차함수의 기울기', tex`a=\frac{y_2-y_1}{x_2-x_1}`, '일차 함수 좌표 직선'],
    ['중등 수학', '연립일차방정식', tex`\begin{cases}2x+y=7\\x-y=2\end{cases}`, '연립방정식'],
    ['중등 수학', '피타고라스 정리', 'a^2+b^2=c^2', '직각삼각형 빗변'],
    ['중등 수학', '원의 넓이', tex`S=\pi r^2`, '원주율 반지름 면적'],
    ['중등 수학', '구의 부피', tex`V=\frac{4}{3}\pi r^3`, '공 반지름'],
    ['중등 수학', '곱셈 공식과 인수분해', 'a^2-b^2=(a+b)(a-b)', '합차 공식'],
    ['중등 수학', '완전제곱식', '(a+b)^2=a^2+2ab+b^2', '곱셈 공식 전개'],
    ['중등 수학', '이차방정식의 근의 공식', tex`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`, '제곱근 판별식'],

    ['고등 수학', '등차수열의 일반항', 'a_n=a_1+(n-1)d', '공차'],
    ['고등 수학', '등비수열의 합 (r ≠ 1)', tex`S_n=\frac{a_1(1-r^n)}{1-r}`, '공비'],
    ['고등 수학', '조합의 수', tex`{}_n\mathrm{C}_r=\frac{n!}{r!(n-r)!}`, '경우의 수 확률'],
    ['고등 수학', '집합의 원소 개수', tex`n(A\cup B)=n(A)+n(B)-n(A\cap B)`, '합집합 교집합'],
    ['고등 수학', '삼각함수의 기본 관계', tex`\sin^2\theta+\cos^2\theta=1`, '사인 코사인'],
    ['고등 수학', '로그의 곱셈 법칙', tex`\log_a xy=\log_a x+\log_a y`, '로그의 성질'],
    ['고등 수학', '2차 정사각행렬', tex`A=\begin{pmatrix}1&2\\3&4\end{pmatrix}`, '이차 행렬'],
    ['고등 수학', '삼각함수의 극한', tex`\lim_{x\to 0}\frac{\sin x}{x}=1`, '미적분 사인'],
    ['고등 수학', '미분계수의 정의', tex`f'(a)=\lim_{h\to 0}\frac{f(a+h)-f(a)}{h}`, '도함수 극한'],
    ['고등 수학', '정적분 계산', tex`\int_0^1 x^2\,dx=\frac{1}{3}`, '미적분 넓이'],

    ['물리', '평균 속도', tex`v=\frac{\Delta x}{\Delta t}`, '변위 시간'],
    ['물리', '뉴턴의 운동 제2법칙', 'F=ma', '힘 질량 가속도'],
    ['물리', '운동 에너지', tex`E_k=\frac{1}{2}mv^2`, '속력 질량'],
    ['물리', '중력에 의한 위치 에너지', 'E_p=mgh', '높이 질량'],
    ['물리', '옴의 법칙', 'V=IR', '전압 전류 저항 전기'],
    ['물리', '파동의 속력', tex`v=f\lambda`, '파장 진동수 주파수'],

    ['화학', '물의 생성 반응', tex`\mathrm{2H_2+O_2\rightarrow 2H_2O}`, '화학 반응식 수소 산소'],
    ['화학', '중화 반응', tex`\mathrm{H^+} + \mathrm{OH^-}\rightarrow\mathrm{H_2O}`, '화학 반응식 이온 산 염기'],
    ['화학', '몰 농도', tex`C=\frac{n}{V}`, '용질 용액 부피'],
    ['화학', '이상 기체 방정식', 'PV=nRT', '압력 부피 온도'],
    ['화학', '질량 퍼센트 농도', tex`\frac{\text{용질의 질량}}{\text{용액의 질량}}\times 100\%`, '백분율 용액'],

    ['생명과학', '광합성 반응식', tex`\mathrm{6CO_2+6H_2O\rightarrow C_6H_{12}O_6+6O_2}`, '생물 이산화탄소 포도당 산소'],
    ['생명과학', '세포 호흡 반응식', tex`\mathrm{C_6H_{12}O_6+6O_2\rightarrow 6CO_2+6H_2O}`, '생물 이산화탄소 포도당 산소'],
    ['생명과학', '광학 현미경의 배율', tex`\text{접안렌즈 배율}\times\text{대물렌즈 배율}`, '생물 관찰'],
    ['생명과학', '개체군 밀도', tex`\frac{\text{개체 수}}{\text{서식지 면적}}`, '생물 생태계'],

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
  ].map(([category, name, latex, keywords = '']) => ({ category, name, latex, keywords }));

  const all = '전체', starred = '즐겨찾기', history = '최근 사용';
  const filters = [all, starred, history, ...new Set(catalog.map(item => item.category))];
  const known = new Map(catalog.map(item => [item.latex, item]));
  const compact = text => text.normalize('NFC').toLowerCase().replace(/\s/g, '');
  function filterCards(items, query) {
    const words = query.trim().split(/\s+/).map(compact);
    return items.filter(({ category, name, latex, keywords }) => {
      const text = compact([category, name, latex, keywords].join(' '));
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

    const actions = element(tile, 'div', 'library-actions');
    element(actions, 'span', 'library-category', subject);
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
    const append = element(actions, 'button', 'plain library-append', '문항에 넣기');
    append.setAttribute('aria-label', name + ' 문항에 넣기');
    append.onclick = () => {
      window.insertWorksheetText('$' + latex + '$');
      remember(latex);
    };
  }

  function render() {
    for (const button of filter.children) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    }
    const stored = category === history ? recent : category === starred ? favorites : null;
    const items = stored ? stored.map((latex, i) => known.get(latex) ||
      { category: '사용자', name: '내 수식 ' + (i + 1), latex }) :
      catalog.filter(item => category === all || category === item.category);
    const shown = filterCards(items, search.value);
    byId('library-count').textContent = category + ' · ' + shown.length + '개' +
      (category === history && privateMode ? ' · 새 기록 저장 꺼짐' : '');
    clear.hidden = category !== history || !recent.length;
    list.replaceChildren();
    if (!shown.length) {
      const message = items.length ? '검색 결과가 없습니다. 다른 검색어를 입력해 보세요.' :
        category === starred ? '수식 옆의 별을 눌러 자주 쓰는 수식을 모아 보세요.' :
        '최근 사용한 수식이 없습니다.';
      element(list, 'p', 'library-empty', message);
    }
    shown.forEach(card);
  }

  for (const name of filters) {
    const button = element(filter, 'button', '', name);
    button.dataset.category = name;
    button.onclick = () => {
      category = name;
      render();
    };
  }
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
