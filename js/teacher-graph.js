// Figures for exam papers: sized in millimetres and labelled like a textbook. The mathematics is in
// graph-math.js, the number line for inequalities in number-line.js, histograms in stat-chart.js and
// plane figures and solids in shape-figure.js.
(() => {
  const inNode = typeof module !== 'undefined' && module.exports;
  const math = inNode ? require('./graph-math') : window.graphMath;
  const numberLine = inNode ? require('./number-line') : window.numberLine;
  const statChart = inNode ? require('./stat-chart') : window.statChart;
  const shapeFigure = inNode ? require('./shape-figure') : window.shapeFigure;

  const curve = (text, label = '', more) => ({ kind: 'curve', text, label, from: '', to: '', dash: false, ...more });
  const point = (x, y, more) => ({ kind: 'point', x, y, name: '', mark: 'none', guide: true, xText: '', yText: '', ...more });
  const shade = (a, b, more) => ({ kind: 'shade', a, b, from: '', to: '', hatch: false, ...more });
  const named = { mark: 'dot', guide: false };
  // [name, what is drawn, bounds, view]. A shade names its curves by their place among the curves.
  const presets = [
    ['이차함수', [curve('x^2 - 2x - 3', 'y=x^2-2x-3'), point('-1', '0'), point('3', '0'), point('0', '-3'), point('1', '-4')],
      [-3, 5, -5, 4.5]],
    ['직선과 포물선', [curve('x^2 - 2', 'y=x^2-2'), curve('x', 'y=x'),
      point('-1', '-1', { ...named, name: 'A' }), point('2', '2', { ...named, name: 'B' })], [-4, 4, -3, 4.5]],
    ['삼각함수', [curve('sin(x)', 'y=sin x')], [-2.2, 7.4, -1.7, 1.7], { numbers: true, pi: true, steps: ['pi/2', '1'] }],
    ['유리함수', [curve('1/(x-1) + 2', 'y=1/(x-1)+2'), point('1', '2')], [-3.5, 5.5, -2, 6]],
    ['지수·로그', [curve('2^x', 'y=2^x'), curve('log_2(x)', 'y=log_2 x'), curve('x', 'y=x', { dash: true }),
      point('0', '1'), point('1', '0')], [-3.5, 5, -3.5, 5], { lock: true }],
    ['원', [curve('x^2 + y^2 = 4', 'x^2+y^2=4'), point('2', '0'), point('0', '2'), point('-2', '0'), point('0', '-2')],
      [-3.2, 3.4, -3, 3.2], { lock: true }],
    ['넓이', [curve('x^2', 'y=x^2'), curve('x + 2', 'y=x+2'), shade(0, 1), point('-1', '1'), point('2', '4')], [-3, 4, -1.2, 6]],
    ['부등식의 영역', [curve('y > x^2 - 2', 'y=x^2-2'), curve('y <= x', 'y=x'), point('-1', '-1'), point('2', '2')],
      [-4, 4, -3, 4.5]],
    ['연립일차부등식', [curve('x >= 0'), curve('y >= 0'), curve('x + 2y <= 6', 'x+2y=6', { at: [5.6, 1.5] }),
      curve('2x + y <= 6', '2x+y=6', { at: [2.7, 4.6] }),
      point('2', '2'), point('3', '0'), point('6', '0'), point('0', '3'), point('0', '6')], [-1.5, 7.5, -1.5, 7], { lock: true }],
    ['시간–속도', [curve('2x', '', { from: '0', to: '2' }), curve('4', '', { from: '2', to: '5' }),
      curve('-2x + 14', '', { from: '5', to: '7' }), point('2', '4'), point('5', '4'), point('7', '0')],
      [-1, 8.5, -1, 5.5], { names: ['t', 'v'] }],
    ['좌표와 점', [point('3', '2', { ...named, name: 'A' }), point('-2', '3', { ...named, name: 'B' }),
      point('-3', '-2', { ...named, name: 'C' }), point('2', '-3', { ...named, name: 'D' })],
      [-5, 5, -4, 4], { grid: true, numbers: true, lock: true }],
    ['정비례', [curve('2x', 'y=2x'), point('1', '2')], [-4, 4, -4, 4], { grid: true, numbers: true, lock: true }],
    ['반비례', [curve('6/x', 'y=6/x'), point('2', '3')], [-7, 7, -7, 7], { grid: true, numbers: true, lock: true, steps: ['2', '2'] }],
    ['꺾은선 그래프', [curve('60x', '', { from: '0', to: '10' }), curve('600', '', { from: '10', to: '20' }),
      curve('600 + 30(x - 20)', '', { from: '20', to: '30' }), point('10', '600'), point('30', '900')],
      [-3, 36, -120, 1080], { names: ['(분)', '(m)'], steps: ['10', '300'], asymptotes: false }],
    ['빈 좌표평면', [], [-6, 6, -4, 4], { grid: true, numbers: true, lock: true }]
  ];
  const range = (text, label = '', more) => ({ kind: 'range', text, label, names: '', ...more });
  const mark = (x, more) => ({ kind: 'mark', x, name: '', mark: 'tick', ...more });
  // [name, what is drawn, view]: inequalities on a number line.
  const linePresets = [
    ['연립부등식', [range('x > -1', '㉠'), range('x <= 3', '㉡')]],
    ['해가 없는 경우', [range('x < -1', '㉠'), range('x >= 2', '㉡')]],
    ['절댓값', [range('|x - 1| <= 2')]],
    ['이차부등식', [range('x^2 - x - 6 > 0')]],
    ['연립이차부등식', [range('x^2 - x - 6 <= 0', '㉠'), range('x^2 - 1 > 0', '㉡')]],
    ['정수인 해', [range('-2 < x <= 3')], { scale: true, span: [-4, 5], step: '1', numbers: true }],
    ['문자 a', [range('x >= 1', '㉠'), range('x < 5/2', '㉡', { names: 'a' })]],
    ['수직선 위의 점', [mark('-5/2', { name: 'A', mark: 'dot' }), mark('-1', { name: 'B', mark: 'dot' }),
      mark('4/3', { name: 'C', mark: 'dot' }), mark('3', { name: 'D', mark: 'dot' })],
      { scale: true, span: [-4, 4], step: '1', numbers: true, name: '' }]
  ];
  const data = (values, label = '') => ({ kind: 'data', values, label });
  // [name, what is drawn, view]: frequencies of classes of equal width.
  const statPresets = [
    ['히스토그램', [data('2, 5, 9, 7, 4, 1')], { start: '10', width: '10', chart: 'bars', names: ['(분)', '(명)'] }],
    ['도수분포다각형', [data('1, 4, 8, 10, 5, 2')], { start: '40', width: '10', chart: 'polygon', names: ['(점)', '(명)'] }],
    ['히스토그램과 다각형', [data('3, 6, 10, 8, 3')], { start: '2', width: '2', chart: 'both', names: ['(시간)', '(명)'] }],
    ['두 자료의 비교', [data('0.05, 0.2, 0.35, 0.3, 0.1', 'A'), data('0.1, 0.3, 0.3, 0.2, 0.1', 'B')],
      { start: '50', width: '10', chart: 'polygon', names: ['(점)', '(상대도수)'] }]
  ];
  // What a figure is made from when nothing else is said.
  const blank = {
    triangle: { rule: 'sss', values: '', names: 'A, B, C', sides: '', angles: '' },
    polygon: { points: '', names: '', sides: '', angles: '', diagonals: 'none' },
    regular: { n: '5', names: '', side: '', angle: '', outer: '', diagonals: 'none' },
    lines: { form: 'parallel', angle: '60', names: '', upper: '', lower: '' },
    sector: { form: 'circle', angle: '60', names: 'O, A, B', radius: '', inner: '', curve: '', shade: false },
    solid: { form: 'cylinder', n: '5', wide: '3', high: '4', base: '', height: '', slant: '' }
  };
  const shape = (kind, more) => ({ kind, ...blank[kind], ...more });
  // [name, the figure]: one figure to a picture.
  const shapePresets = [
    ['삼각형', [shape('triangle', { values: '5, 7, 6', sides: '5 cm, 7 cm, 6 cm' })]],
    ['직각삼각형', [shape('triangle', { rule: 'sas', values: '3, 90, 4', sides: '3 cm, 4 cm, x cm', angles: ', 90°, ' })]],
    ['각', [shape('lines', { form: 'angle', angle: '50', names: 'O, A, B', upper: '50°' })]],
    ['맞꼭지각', [shape('lines', { form: 'cross', angle: '60', names: 'l, m', upper: 'a, b, c, d' })]],
    ['평행선과 각', [shape('lines', { names: 'l, m, n', upper: 'a, b, c, d', lower: 'e, f, g, h' })]],
    ['사각형', [shape('polygon', { points: '(1.5,3), (0,0), (5,0), (6.5,3)', names: 'A, B, C, D', angles: ', 65°, , ' })]],
    ['정다각형', [shape('regular', { names: 'A, B, C, D, E', diagonals: 'one' })]],
    ['내각과 외각', [shape('regular', { n: '6', angle: 'x', outer: 'y' })]],
    ['부채꼴', [shape('sector', { form: 'sector', radius: '6 cm', inner: '60°' })]],
    ['원과 부채꼴', [shape('sector', { angle: '120', inner: '120°', shade: true })]],
    ['현과 활꼴', [shape('sector', { form: 'chord', angle: '110', shade: true })]],
    ['각기둥', [shape('solid', { form: 'prism' })]],
    ['각뿔', [shape('solid', { form: 'pyramid', n: '4', height: 'h' })]],
    ['원기둥', [shape('solid', { base: '3 cm', height: '4 cm' })]],
    ['원뿔', [shape('solid', { form: 'cone', base: '3 cm', height: '4 cm', slant: '5 cm' })]],
    ['구', [shape('solid', { form: 'sphere', base: 'r' })]]
  ];

  // Millimetres on paper to CSS pixels at 96 per inch. Around the plot: arrows and axis names at the
  // right and top, and room at the left and bottom for numbers beside an axis at the edge.
  function frame({ mm, lock, font, bounds }, xName, yName) {
    const size = font * 4 / 3;
    const left = size * 1.4, bottom = size * 1.4;
    const right = 14 + xName.w + 2, top = 13 + yName.up + yName.down + 2;
    const W = Math.round(mm[0] * 96 / 25.4), w = W - left - right;
    const H = Math.round(lock ? w * (bounds[3] - bounds[2]) / (bounds[1] - bounds[0]) + top + bottom : mm[1] * 96 / 25.4);
    return { W, H, size, plot: { x: left, y: top, w, h: H - top - bottom } };
  }

  if (inNode) {
    module.exports = { presets, linePresets, statPresets, shapePresets, frame };
    return;
  }

  const page = document.getElementById('graph-page');
  if (!page) return;
  const find = selector => page.querySelector(selector);
  const all = selector => [...page.querySelectorAll(selector)];
  const text = 'type="text" spellcheck="false" autocomplete="off"';
  const remove = '<button type="button" class="plain" data-remove aria-label="삭제">×</button>';
  const templates = {
    curve: `<div class="graph-main"><span class="graph-tag"></span>
        <input ${text} data-key="text" maxlength="180" placeholder="x^2 + 1" aria-label="식">${remove}</div>
      <div class="graph-more">
        <label>이름표<input ${text} data-key="label" maxlength="60" placeholder="y=f(x)"></label>
        <button type="button" class="plain" data-fill>식 그대로</button>
        <label>구간<input ${text} data-key="from" maxlength="40" aria-label="구간의 처음"><span>~</span>
          <input ${text} data-key="to" maxlength="40" aria-label="구간의 끝"></label>
        <label class="graph-check"><input type="checkbox" data-key="dash">점선</label>
      </div>`,
    point: `<div class="graph-main"><span class="graph-tag">점</span><span>(</span>
        <input ${text} data-key="x" maxlength="40" placeholder="x" aria-label="점의 x좌표"><span>,</span>
        <input ${text} data-key="y" maxlength="40" placeholder="y" aria-label="점의 y좌표"><span>)</span>${remove}</div>
      <div class="graph-more">
        <label>이름<input ${text} data-key="name" maxlength="30" placeholder="A"></label>
        <label>모양<select data-key="mark"><option value="dot">●</option><option value="open">○</option>
          <option value="none">없음</option></select></label>
        <label class="graph-check"><input type="checkbox" data-key="guide">축에 값 표시</label>
        <label>값<input ${text} data-key="xText" maxlength="30" aria-label="x축에 쓸 값"><span>,</span>
          <input ${text} data-key="yText" maxlength="30" aria-label="y축에 쓸 값"></label>
      </div>`,
    shade: `<div class="graph-main"><span class="graph-tag">색칠</span>
        <select data-key="a" aria-label="색칠할 영역의 한쪽"></select><span>와</span>
        <select data-key="b" aria-label="색칠할 영역의 다른 쪽"></select><span>사이</span>${remove}</div>
      <div class="graph-more">
        <label>구간<input ${text} data-key="from" maxlength="40" placeholder="교점" aria-label="구간의 처음"><span>~</span>
          <input ${text} data-key="to" maxlength="40" placeholder="교점" aria-label="구간의 끝"></label>
        <label class="graph-check"><input type="checkbox" data-key="hatch">빗금</label>
      </div>`,
    range: `<div class="graph-main"><span class="graph-tag"></span>
        <input ${text} data-key="text" maxlength="180" placeholder="x > -1" aria-label="부등식">${remove}</div>
      <div class="graph-more">
        <label>이름표<input ${text} data-key="label" maxlength="30" placeholder="㉠"></label>
        <label>값 표시<input ${text} data-key="names" maxlength="60" placeholder="a, b"></label>
      </div>`,
    mark: `<div class="graph-main"><span class="graph-tag">점</span>
        <input ${text} data-key="x" maxlength="40" placeholder="0" aria-label="수직선 위의 값">${remove}</div>
      <div class="graph-more">
        <label>이름<input ${text} data-key="name" maxlength="30" placeholder="a"></label>
        <label>모양<select data-key="mark"><option value="tick">눈금</option><option value="dot">●</option>
          <option value="open">○</option></select></label>
      </div>`,
    data: `<div class="graph-main"><span class="graph-tag"></span>
        <input ${text} data-key="values" maxlength="200" placeholder="2, 5, 9, 7, 4" aria-label="계급마다의 도수">${remove}</div>
      <div class="graph-more">
        <label>이름<input ${text} data-key="label" maxlength="30" placeholder="1반"></label>
      </div>`,
    triangle: `<div class="graph-main"><span class="graph-tag">삼각형</span>
        <select data-key="rule" aria-label="삼각형을 정하는 조건"><option value="sss">세 변 AB, BC, CA</option>
          <option value="sas">두 변과 끼인각 AB, ∠B, BC</option><option value="asa">한 변과 양 끝 각 ∠B, BC, ∠C</option></select>
        <input ${text} data-key="values" maxlength="60" placeholder="5, 7, 6" aria-label="변의 길이와 각의 크기"></div>
      <div class="graph-more">
        <label>꼭짓점<input ${text} data-key="names" maxlength="30" placeholder="A, B, C"></label>
        <label>변에 쓸 글자<input ${text} data-key="sides" maxlength="60" placeholder="AB, BC, CA 순서"></label>
        <label>각에 쓸 글자<input ${text} data-key="angles" maxlength="60" placeholder="∠A, ∠B, ∠C 순서"></label>
      </div>`,
    polygon: `<div class="graph-main"><span class="graph-tag">다각형</span>
        <input ${text} data-key="points" maxlength="200" placeholder="(0,0), (4,0), (5,3), (1,3)" aria-label="꼭짓점의 좌표"></div>
      <div class="graph-more">
        <label>꼭짓점<input ${text} data-key="names" maxlength="60" placeholder="A, B, C, D"></label>
        <label>변에 쓸 글자<input ${text} data-key="sides" maxlength="90" placeholder="적은 순서대로"></label>
        <label>각에 쓸 글자<input ${text} data-key="angles" maxlength="90" placeholder="적은 순서대로"></label>
        <label>대각선<select data-key="diagonals"><option value="none">없음</option><option value="one">한 꼭짓점에서</option>
          <option value="all">모두</option></select></label>
      </div>`,
    regular: `<div class="graph-main"><span class="graph-tag">정다각형</span><span>변의 수</span>
        <input ${text} data-key="n" maxlength="2" inputmode="numeric" placeholder="5" aria-label="변의 수"></div>
      <div class="graph-more">
        <label>꼭짓점<input ${text} data-key="names" maxlength="60" placeholder="A, B, C, D, E"></label>
        <label>한 변<input ${text} data-key="side" maxlength="30" placeholder="4 cm"></label>
        <label>한 내각<input ${text} data-key="angle" maxlength="30" placeholder="x"></label>
        <label>한 외각<input ${text} data-key="outer" maxlength="30" placeholder="y"></label>
        <label>대각선<select data-key="diagonals"><option value="none">없음</option><option value="one">한 꼭짓점에서</option>
          <option value="all">모두</option></select></label>
      </div>`,
    lines: `<div class="graph-main"><span class="graph-tag">각</span>
        <select data-key="form" aria-label="그림의 종류"><option value="angle">각 하나</option><option value="cross">두 직선이 만남</option>
          <option value="parallel">평행선과 한 직선</option></select>
        <input ${text} data-key="angle" maxlength="20" placeholder="60" aria-label="각의 크기(도)"><span>°</span></div>
      <div class="graph-more">
        <label>이름<input ${text} data-key="names" maxlength="30" placeholder="l, m, n"></label>
        <label>각에 쓸 글자<input ${text} data-key="upper" maxlength="60" placeholder="a, b, c, d"></label>
        <label>아래 교점의 각<input ${text} data-key="lower" maxlength="60" placeholder="e, f, g, h"></label>
      </div>`,
    sector: `<div class="graph-main"><span class="graph-tag">원</span>
        <select data-key="form" aria-label="그림의 종류"><option value="circle">원 안의 부채꼴</option><option value="sector">부채꼴만</option>
          <option value="chord">현과 활꼴</option></select>
        <input ${text} data-key="angle" maxlength="20" placeholder="60" aria-label="중심각의 크기(도)"><span>°</span></div>
      <div class="graph-more">
        <label>이름<input ${text} data-key="names" maxlength="30" placeholder="O, A, B"></label>
        <label>반지름<input ${text} data-key="radius" maxlength="30" placeholder="6 cm"></label>
        <label>중심각<input ${text} data-key="inner" maxlength="30" placeholder="60°"></label>
        <label>호<input ${text} data-key="curve" maxlength="30" placeholder="4π cm"></label>
        <label class="graph-check"><input type="checkbox" data-key="shade">색칠</label>
      </div>`,
    solid: `<div class="graph-main"><span class="graph-tag">입체</span>
        <select data-key="form" aria-label="입체도형의 종류"><option value="prism">각기둥</option><option value="pyramid">각뿔</option>
          <option value="frustum">각뿔대</option><option value="cylinder">원기둥</option><option value="cone">원뿔</option>
          <option value="conefrustum">원뿔대</option><option value="sphere">구</option></select></div>
      <div class="graph-more">
        <label>밑면의 변의 수<input ${text} data-key="n" maxlength="1" inputmode="numeric" placeholder="5"></label>
        <label>밑면 : 높이<input ${text} data-key="wide" maxlength="12" placeholder="3" aria-label="밑면의 반지름"><span>:</span>
          <input ${text} data-key="high" maxlength="12" placeholder="4" aria-label="높이"></label>
        <label>반지름·밑변<input ${text} data-key="base" maxlength="30" placeholder="3 cm"></label>
        <label>높이<input ${text} data-key="height" maxlength="30" placeholder="4 cm"></label>
        <label>모선<input ${text} data-key="slant" maxlength="30" placeholder="5 cm"></label>
      </div>`
  };
  const check = (id, label, on) => `<label><input type="checkbox" id="graph-${id}"${on ? ' checked' : ''}>${label}</label>`;
  const examples = (list, kind) => list.map(([name], i) =>
    '<button type="button" data-preset="' + i + '" data-for="' + kind + '">' + name + '</button>').join('');
  // The page draws a coordinate plane, a number line, a chart of frequencies or a figure; data-for names
  // the ones a control belongs to.
  page.dataset.mode = 'plane';
  page.innerHTML = `
    <div class="workspace">
      <div class="graph-presets">
        <h2 class="panel-label">그래프</h2>
        <div class="graph-modes" role="group" aria-label="그림 종류">
          <button type="button" data-mode="plane" aria-pressed="true">좌표평면</button>
          <button type="button" data-mode="line" aria-pressed="false">수직선</button>
          <button type="button" data-mode="stat" aria-pressed="false">통계</button>
          <button type="button" data-mode="shape" aria-pressed="false">도형</button>
        </div>
        <div class="graph-examples" role="group" aria-label="예제">${examples(presets, 'plane')}${examples(linePresets, 'line')}${examples(statPresets, 'stat')}${examples(shapePresets, 'shape')}</div>
      </div>
      <div class="graph-layout">
        <div class="graph-editor">
          <div class="graph-strip"><h3>그릴 것</h3></div>
          <div id="graph-items"></div>
          <div class="graph-add">
            <button type="button" class="plain" data-add="curve" data-for="plane">＋ 식</button>
            <button type="button" class="plain" data-add="point" data-for="plane">＋ 점</button>
            <button type="button" class="plain" data-add="shade" data-for="plane">＋ 색칠</button>
            <button type="button" class="plain" data-add="range" data-for="line">＋ 부등식</button>
            <button type="button" class="plain" data-add="mark" data-for="line">＋ 점</button>
            <button type="button" class="plain" data-add="data" data-for="stat">＋ 비교할 자료</button>
          </div>
          <details class="graph-help">
            <summary>입력 방법</summary>
            <div data-for="plane">
              <p>식은 x^2 - 2처럼 쓰면 y = x^2 - 2로 그립니다. 세로선은 x = 2, 원과 같은 곡선은 x^2 + y^2 = 4처럼 등식으로 씁니다. 곱셈은 2x, 분수는 (x+1)/(x-2)입니다.</p>
              <p>sqrt(x), |x|, log(x), log_2(x), ln(x), exp(x), sin(x), cos(x), tan(x)를 쓸 수 있습니다. 각도는 라디안이고 원주율은 pi입니다.</p>
              <p>y &gt; x + 1, x^2 + y^2 &lt;= 4, 1 &lt; x &lt; 3처럼 부등식을 쓰면 그 영역을 표시합니다. 경계선은 &lt;, &gt;이면 점선(경계 제외), &lt;=, &gt;=이면 실선(경계 포함)입니다. 부등식이 여럿이면 공통부분을 표시하고, ‘부등식의 영역’에서 각각 표시하거나 빗금으로 바꿉니다.</p>
              <p>구간을 넣으면 그 사이만 그립니다. 점은 좌표에 -1/2나 pi/2도 쓸 수 있고, ‘축에 값 표시’를 켜면 축까지 점선을 긋고 값을 적습니다. 값 칸에 a처럼 적으면 숫자 대신 그 글자를 씁니다.</p>
              <p>이름표는 그림에서 끌어 옮길 수 있고, 두 번 누르면 자동 위치로 돌아갑니다.</p>
            </div>
            <div data-for="line">
              <p>부등식은 x &gt; -1, x &lt;= 3, -2 &lt;= x &lt; 5처럼 씁니다. 2x - 1 &lt; 5, |x - 1| &lt;= 2, x^2 - x - 6 &gt; 0처럼 풀지 않은 식을 적어도 해를 구해 그립니다.</p>
              <p>줄마다 높이를 달리해 그리고, 두 줄 이상이면 공통부분을 표시합니다. ●은 그 값을 포함하고 ○은 포함하지 않습니다. 그림 위에 적힌 해가 정답과 같은지 확인하세요.</p>
              <p>‘값 표시’에 a처럼 적으면 경계의 숫자 대신 그 글자를 씁니다. 경계가 둘이면 a, b처럼 작은 값부터 쉼표로 나눕니다.</p>
              <p>경계는 순서대로 고르게 놓습니다. ‘값에 비례’를 켜면 실제 간격대로 놓고 눈금과 숫자를 넣을 수 있습니다.</p>
              <p>부등식 없이 ‘＋ 점’만 넣고 ‘값에 비례’를 켜면 수직선 위의 수 -5/2, 4/3 같은 점을 이름과 함께 찍습니다.</p>
            </div>
            <div data-for="stat">
              <p>계급마다의 도수를 작은 계급부터 2, 5, 9, 7, 4처럼 쉼표로 나누어 적습니다. 상대도수는 0.1, 0.25처럼 적습니다.</p>
              <p>‘첫 계급의 시작’과 ‘계급의 크기’로 가로축의 값을 정합니다. 시작이 10, 크기가 10이면 10, 20, 30, …을 적습니다.</p>
              <p>도수분포다각형은 양 끝에 도수가 0인 계급을 하나씩 두고 그립니다. ‘＋ 비교할 자료’로 줄을 더하면 실선, 점선 순서로 겹쳐 그리고 이름을 오른쪽 위에 적습니다.</p>
              <p>축 이름에는 (분), (명)처럼 단위를 적습니다.</p>
            </div>
            <div data-for="shape">
              <p>위에서 도형을 고르고 수를 바꾸면 그 모양대로 그립니다. 삼각형은 세 변, 두 변과 끼인각, 한 변과 양 끝 각 가운데 하나로 정합니다.</p>
              <p>꼭짓점, 변, 각에 쓸 글자는 A, B, C처럼 쉼표로 나누어 순서대로 적고, 비워 둔 자리는 쓰지 않습니다. 각에 글자를 적으면 그 각에 호를 그리고, 직각에는 90°라고 적으면 직각 표시만 합니다.</p>
              <p>다각형은 꼭짓점의 좌표를 시계 반대 방향으로 (0,0), (4,0), (5,3), (1,3)처럼 적습니다. 모눈종이에 그린다고 생각하면 됩니다.</p>
              <p>평행선과 각에서 각에 쓸 글자는 교점마다 오른쪽 위, 왼쪽 위, 왼쪽 아래, 오른쪽 아래 순서입니다.</p>
              <p>가로와 세로는 그림이 들어갈 가장 큰 크기이고, 도형의 모양에 맞추어 남는 쪽을 잘라 냅니다.</p>
            </div>
          </details>
          <div data-for="plane">
            <div class="graph-strip graph-range"><h3>좌표 범위</h3><button type="button" class="plain" id="graph-reset">범위 초기화</button></div>
            ${['x', 'y'].map(axis => '<div class="graph-limits"><span>' + axis + '</span>' +
              '<input type="number" step="any" aria-label="' + axis + ' 최솟값"><span>~</span>' +
              '<input type="number" step="any" aria-label="' + axis + ' 최댓값">' +
              '<input ' + text + ' id="graph-' + axis + 'step" maxlength="20" placeholder="간격 자동" aria-label="' + axis + ' 눈금 간격"></div>').join('')}
          </div>
          <div data-for="line">
            <div class="graph-strip graph-range"><h3>수직선</h3></div>
            <div class="graph-options">
              ${check('arrow', '화살표', true)}
              <label>공통부분<select id="graph-common"><option value="hatch">빗금</option><option value="fill">색칠</option>
                <option value="none">표시 안 함</option></select></label>
            </div>
            <div class="graph-options">${check('scale', '값에 비례')}${check('linenumbers', '눈금 숫자')}</div>
            <div class="graph-limits graph-span"><span>x</span>
              <input type="number" step="any" id="graph-from" value="-5" aria-label="수직선의 왼쪽 끝 값"><span>~</span>
              <input type="number" step="any" id="graph-to" value="5" aria-label="수직선의 오른쪽 끝 값">
              <input ${text} id="graph-linestep" maxlength="20" placeholder="간격 자동" aria-label="눈금 간격"></div>
          </div>
          <div data-for="stat">
            <div class="graph-strip graph-range"><h3>계급</h3></div>
            <div class="graph-size">
              <label>첫 계급의 시작<input ${text} id="graph-start" maxlength="20" value="0"></label>
              <label>계급의 크기<input ${text} id="graph-class" maxlength="20" value="10"></label>
              <label>세로 눈금 간격<input ${text} id="graph-statstep" maxlength="20" placeholder="자동"></label>
            </div>
            <div class="graph-options">
              <label>그림<select id="graph-chart"><option value="bars">히스토그램</option><option value="polygon">도수분포다각형</option>
                <option value="both">히스토그램과 도수분포다각형</option></select></label>
              ${check('statgrid', '눈금선', true)}
            </div>
          </div>
          <div class="graph-strip graph-range"><h3>그림</h3><span id="graph-note"></span></div>
          <div class="graph-size">
            <label>가로<input type="number" id="graph-width" min="30" max="140" step="1" value="60">mm</label>
            <label>세로<input type="number" id="graph-height" min="25" max="200" step="1" value="50">mm</label>
            <label>글자<select id="graph-font"><option>8</option><option selected>9</option><option>10</option><option>11</option></select>pt</label>
          </div>
          <div class="graph-size" data-for="plane line stat">
            <label>축 이름<input ${text} id="graph-xname" maxlength="16" value="x" aria-label="가로축 이름">
              <input ${text} id="graph-yname" maxlength="16" value="y" aria-label="세로축 이름" data-for="plane stat"></label>
          </div>
          <div class="graph-options" data-for="plane">
            ${check('lock', '눈금 1:1')}${check('grid', '눈금선')}${check('numbers', '숫자')}
            ${check('pi', 'π 눈금')}${check('asymptotes', '점근선', true)}${check('mono', '흑백', true)}
          </div>
          <div class="graph-options" data-for="plane">
            <label>부등식의 영역<select id="graph-region"><option value="common-fill">공통부분 색칠</option>
              <option value="common-hatch">공통부분 빗금</option><option value="each-fill">각각 색칠</option>
              <option value="each-hatch">각각 빗금</option></select></label>
          </div>
        </div>
        <div class="graph-output">
          <div class="graph-strip">
            <span id="graph-point">그래프를 끌어 이동하세요</span>
            <button type="button" class="btn icon-btn" id="graph-minus" aria-label="그래프 축소" data-for="plane">−</button>
            <button type="button" class="btn icon-btn" id="graph-plus" aria-label="그래프 확대" data-for="plane">＋</button>
          </div>
          <div class="graph-paper">
            <canvas role="img"></canvas>
            <p id="graph-warning" role="status" hidden></p>
          </div>
          <div class="graph-actions">
            <button type="button" class="btn" id="graph-copy"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-copy"/></svg>이미지 복사</button>
            <button type="button" class="btn" id="graph-save"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-download"/></svg>PNG 저장</button>
            <button type="button" class="btn primary" id="graph-insert">문서에 넣기</button>
          </div>
        </div>
      </div>
    </div>`;

  const canvas = find('canvas');
  const limits = all('.graph-limits:not(.graph-span) input[type="number"]');
  const family = '"Times New Roman", Times, "Liberation Serif", "Nimbus Roman", "Noto Serif KR", AppleMyungjo, Batang, serif';
  const palette = ['#b82d58', '#1e649b', '#138168', '#a8620a', '#6a44a6', '#4b5563'];
  const ink = '#161616';
  let items = [], serial = 0, selected = 0, dragging, pending;
  let mode = 'plane';
  const kept = {};                      // what the other mode was showing, for coming back to it
  let ownHeight = 50, locked = false;   // the height the teacher typed, kept while the figure computes another
  let shown;        // the last drawing: sizes and bounds, for the pointer
  let hits = [];    // labels that can be dragged: { rect, item } in canvas pixels

  const view = () => ({
    bounds: limits.map(field => field.valueAsNumber),
    steps: [find('#graph-xstep').value, find('#graph-ystep').value],
    mm: [find('#graph-width').valueAsNumber, find('#graph-height').valueAsNumber],
    font: +find('#graph-font').value,
    names: [find('#graph-xname').value.trim(), find('#graph-yname').value.trim()],
    span: [find('#graph-from').valueAsNumber, find('#graph-to').valueAsNumber],
    linestep: find('#graph-linestep').value,
    common: find('#graph-common').value,
    region: find('#graph-region').value,
    classes: [find('#graph-start').value, find('#graph-class').value, find('#graph-statstep').value],
    chart: find('#graph-chart').value,
    ...Object.fromEntries(['lock', 'grid', 'numbers', 'pi', 'asymptotes', 'mono', 'arrow', 'scale', 'linenumbers', 'statgrid']
      .map(key => [key, find('#graph-' + key).checked]))
  });
  const colour = index => find('#graph-mono').checked ? ink : palette[index % palette.length];
  const field = (item, key) => item.row.querySelector('[data-key="' + key + '"]');

  // The bitmap for a W × H figure: 600 dpi for print, less only for a figure so large that it would be unwieldy.
  function bitmap(W, H) {
    const density = Math.min(6.25, Math.sqrt(8e6 / (W * H)));
    const cw = Math.round(W * density), ch = Math.round(H * density);
    if (canvas.width !== cw || canvas.height !== ch) Object.assign(canvas, { width: cw, height: ch });
    // Shown at twice the printed size: a wider figure looks wider and its type stays the same.
    canvas.style.width = 2 * W + 'px';
    return [cw, ch];
  }
  const pen = ctx => (path, stroke, width, dash = []) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(path[0], path[1]);
    for (let k = 2; k < path.length; k += 2) ctx.lineTo(path[k], path[k + 1]);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Labels go on last, each over a white halo that parts whatever runs behind it.
  function print(ctx, labels, size) {
    for (const { box, x, y, tint = ink } of labels) {
      for (const halo of [true, false]) {
        ctx.strokeStyle = halo ? '#fff' : tint;
        ctx.fillStyle = tint;
        for (const mark of box.ink) {
          if (mark.line) {
            ctx.lineWidth = mark.width + (halo ? size * .2 : 0);
            ctx.beginPath();
            ctx.moveTo(x + mark.line[0], y + mark.line[1]);
            for (let k = 2; k < mark.line.length; k += 2) ctx.lineTo(x + mark.line[k], y + mark.line[k + 1]);
            ctx.stroke();
          } else {
            ctx.font = mark.font;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.lineWidth = size * .22;
            if (halo) ctx.strokeText(mark.text, x + mark.x, y + mark.y);
            else ctx.fillText(mark.text, x + mark.x, y + mark.y);
          }
        }
      }
    }
  }

  // A number line: its height follows from what is on it.
  function drawLine() {
    const v = view(), problems = [];
    const ctx = canvas.getContext('2d');
    const fail = (input, message) => {
      input.setAttribute('aria-invalid', 'true');
      problems.push(message);
    };
    if (!(v.mm[0] >= 30 && v.mm[0] <= 140)) return { fatal: '그림의 가로 크기는 30~140mm로 입력하세요.' };
    let scale;
    if (v.scale) {
      const [min, max] = v.span;
      if (!math.validRange([min, max, 0, 1])) {
        return { fatal: '수직선의 두 끝값은 −100000~100000 사이에서 오른쪽이 왼쪽보다 0.001 이상 크도록 입력하세요.' };
      }
      let step = 0;
      if (v.linestep.trim()) {
        try {
          step = math.constant(v.linestep);
        } catch { /* Reported below. */ }
        if (!(step > 0)) {
          fail(find('#graph-linestep'), '눈금 간격은 0.5, 1, 2 같은 양수로 입력하세요.');
          step = 0;
        }
      }
      scale = { min, max, ticks: math.ticks(min, max, v.mm[0] / 6, step), numbers: v.linenumbers };
    }
    const size = v.font * 4 / 3, W = Math.round(v.mm[0] * 96 / 25.4);
    const measure = (string, font) => {
      ctx.font = font;
      return ctx.measureText(string).width;
    };
    const type = (source, stack) => math.layout(math.mathParts(source, stack), size, measure, family);
    const rows = [], marks = [];
    for (const item of items) {
      try {
        if (item.kind === 'range' && item.text.trim()) {
          rows.push({ set: numberLine.solve(item.text), label: item.label.trim(), names: item.names.split(',').map(name => name.trim()) });
        } else if (item.kind === 'mark' && item.x.trim()) {
          marks.push({ value: math.constant(item.x), name: item.name.trim(), mark: item.mark });
        }
      } catch (error) {
        if (item.kind === 'range') fail(field(item, 'text'), (item.index + 1) + '번 부등식 · ' + error.message);
        else fail(field(item, 'x'), '점의 값은 2, -1/2, sqrt(2) 같은 수로 입력하세요.');
      }
    }
    const figure = numberLine.figure({ W, size, rows, marks, scale, arrow: v.arrow, axis: v.names[0], common: v.common }, type);
    const { H } = figure, [cw, ch] = bitmap(W, H);
    shown = { W, H, dpi: 96 * cw / W };
    hits = [];
    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    const line = pen(ctx);
    for (const [x0, top, x1, bottom] of figure.fills) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, top, x1 - x0, bottom - top);
      if (v.common === 'hatch') {
        ctx.clip();
        const gap = size * .36, tall = bottom - top;
        for (let x = Math.floor((x0 - tall) / gap) * gap; x < x1; x += gap) line([x, bottom, x + tall, top], ink, .45);
      } else {
        ctx.globalAlpha = .16;
        ctx.fillStyle = ink;
        ctx.fill();
      }
      ctx.restore();
    }
    for (const { path, width } of figure.strokes) line(path, ink, width);
    ctx.fillStyle = ink;
    if (figure.arrow) {
      ctx.beginPath();
      ctx.moveTo(figure.arrow[0], figure.arrow[1]);
      ctx.lineTo(figure.arrow[2], figure.arrow[3]);
      ctx.lineTo(figure.arrow[4], figure.arrow[5]);
      ctx.fill();
    }
    for (const { x, y, r, closed } of figure.dots) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = closed ? ink : '#fff';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = .8;
      ctx.stroke();
    }
    print(ctx, figure.labels, size);
    // The solution in words, to check the figure against the answer.
    const sets = rows.map(row => row.set), shared = sets.length ? sets.reduce((a, b) => numberLine.intersect(a, b)) : [];
    const note = problems.length || !sets.length && marks.length ? '' : !sets.length ? '부등식을 적으면 수직선에 그립니다'
      : !shared.length ? (sets.length > 1 ? '공통부분이 없습니다' : '해가 없습니다')
      : (sets.length > 1 ? '공통부분: ' : '해: ') + numberLine.words(shared, v.names[0] || 'x', value => figure.given.get(value));
    return { problems, W, H, note };
  }

  // A figure laid out by stat-chart.js or shape-figure.js: grey fills, lines, dots, then labels.
  function paint(ctx, figure, size) {
    const { W, H } = figure, [cw, ch] = bitmap(W, H);
    shown = { W, H, dpi: 96 * cw / W };
    hits = [];
    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    for (const { path } of figure.fills) {
      ctx.beginPath();
      ctx.moveTo(path[0], path[1]);
      for (let k = 2; k < path.length; k += 2) ctx.lineTo(path[k], path[k + 1]);
      ctx.fillStyle = '#dedede';
      ctx.fill();
    }
    const line = pen(ctx), dashes = { dash: [size * .34, size * .24], dot: [size * .1, size * .2] };
    for (const { path, width, dash, tone } of figure.strokes) line(path, tone === 'grid' ? '#c4c4c4' : ink, width, dashes[dash]);
    for (const { x, y, r, closed } of figure.dots) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = closed ? ink : '#fff';
      ctx.fill();
    }
    print(ctx, figure.labels, size);
  }
  // The typed size of the picture in pixels, with what every figure needs to write its labels.
  function sheet() {
    const v = view(), ctx = canvas.getContext('2d');
    if (!(v.mm[0] >= 30 && v.mm[0] <= 140) || !(v.mm[1] >= 25 && v.mm[1] <= 200)) {
      return { fatal: '그림 크기는 가로 30~140mm, 세로 25~200mm로 입력하세요.' };
    }
    const size = v.font * 4 / 3;
    const measure = (string, font) => {
      ctx.font = font;
      return ctx.measureText(string).width;
    };
    return { v, ctx, size, W: Math.round(v.mm[0] * 96 / 25.4), H: Math.round(v.mm[1] * 96 / 25.4),
      type: (source, stack) => math.layout(math.mathParts(source, stack), size, measure, family) };
  }

  function drawStat() {
    const { fatal, v, ctx, size, W, H, type } = sheet(), problems = [];
    if (fatal) return { fatal };
    const fail = (input, message) => {
      input.setAttribute('aria-invalid', 'true');
      problems.push(message);
    };
    // A number in one of the fields under "계급", or what stands in for it while it is wrong.
    const given = (id, source, message, fits, otherwise) => {
      let value = NaN;
      try {
        value = math.constant(source);
      } catch { /* Reported below. */ }
      if (fits(value)) return value;
      fail(find(id), message);
      return otherwise;
    };
    const start = given('#graph-start', v.classes[0], '첫 계급의 시작을 0, 10, 2.5 같은 수로 입력하세요.', Number.isFinite, 0);
    const width = given('#graph-class', v.classes[1], '계급의 크기를 5, 10 같은 양수로 입력하세요.', value => value > 0 && value < Infinity, 1);
    const step = v.classes[2].trim()
      ? given('#graph-statstep', v.classes[2], '세로 눈금 간격은 1, 2, 0.1 같은 양수로 입력하세요.', value => value > 0 && value < Infinity, 0) : 0;
    const series = [];
    for (const item of items) {
      if (item.kind !== 'data' || !item.values.trim()) continue;
      try {
        series.push({ values: statChart.frequencies(item.values), label: item.label.trim() });
      } catch (error) {
        fail(field(item, 'values'), (item.index + 1) + '번 자료 · ' + error.message);
      }
    }
    let figure;
    try {
      figure = statChart.chart({ W, H, size, start, width, series, kind: v.chart, names: v.names, step, grid: v.statgrid }, type);
    } catch (error) {
      return { fatal: error.message };
    }
    paint(ctx, figure, size);
    // The totals, to check the numbers against the table.
    const sum = one => +one.values.reduce((total, value) => total + value, 0).toPrecision(10);
    const note = problems.length ? '' : !series.length ? '계급마다의 도수를 적으면 그립니다'
      : series.map((one, k) => (one.label ? one.label + '의 합' : (series.length > 1 ? (k + 1) + '번 ' : '') + '도수의 합') + ' ' + sum(one)).join(' · ');
    return { problems, W, H, note };
  }

  function drawShape() {
    const { fatal, ctx, size, W, H, type } = sheet();
    if (fatal) return { fatal };
    const item = items.find(one => shapeFigure.kinds.includes(one.kind));
    if (!item) return { fatal: '위에서 그릴 도형을 고르세요.' };
    let figure;
    try {
      const { row, id, index, ...spec } = item;
      figure = shapeFigure.figure({ W, H, size, ...spec }, type);
    } catch (error) {
      return { fatal: error.message };
    }
    paint(ctx, figure, size);
    return { problems: [], W: figure.W, H: figure.H, note: figure.note };
  }

  // Draws what is valid and returns what is not: `fatal` leaves no figure, `problems` leave items out.
  const draw = () => ({ line: drawLine, stat: drawStat, shape: drawShape }[mode] || drawPlane)();
  function drawPlane() {
    const v = view(), problems = [];
    const ctx = canvas.getContext('2d');
    const fail = (input, message) => {
      input.setAttribute('aria-invalid', 'true');
      problems.push(message);
    };
    const [left, right, bottom, top] = v.bounds;
    if (!math.validRange(v.bounds)) return { fatal: '범위의 두 끝값은 −100000~100000 사이에서 최댓값이 최솟값보다 0.001 이상 크도록 입력하세요.' };
    if (!(v.mm[0] >= 30 && v.mm[0] <= 140) || !v.lock && !(v.mm[1] >= 25 && v.mm[1] <= 200)) {
      return { fatal: '그림 크기는 가로 30~140mm, 세로 25~200mm로 입력하세요.' };
    }
    const measure = (string, font) => {
      ctx.font = font;
      return ctx.measureText(string).width;
    };
    const type = (source, stack) => math.layout(math.mathParts(source, stack), v.font * 4 / 3, measure, family);
    const names = v.names.map(name => type(name, false));
    const { W, H, size, plot } = frame(v, ...names);
    const { w, h } = plot;
    if (w < 40 || h < 30 || H > 760) {
      return { fatal: v.lock ? '눈금 1:1로는 이 범위를 그릴 수 없습니다. 범위나 가로 크기를 바꾸거나 1:1을 끄세요.' : '그림이 너무 작습니다. 크기를 키우거나 축 이름을 줄이세요.' };
    }
    const [cw, ch] = bitmap(W, H);
    shown = { W, H, plot, bounds: v.bounds, dpi: 96 * cw / W };
    hits = [];

    const X = x => w * (x - left) / (right - left), Y = y => h * (top - y) / (top - bottom);
    const x0 = X(0), y0 = Y(0);
    const hasX = y0 >= 0 && y0 <= h, hasY = x0 >= 0 && x0 <= w;
    const axisX = hasY ? x0 : 0, axisY = hasX ? y0 : h;
    const number = (item, key, empty) => {
      const source = String(item[key]).trim();
      if (!source) return empty;
      try {
        return math.constant(source);
      } catch (error) {
        fail(field(item, key), error.message);
        return NaN;
      }
    };

    // What each row means, before anything is painted.
    const curves = new Map(), regions = [];
    for (const item of items) {
      if (item.kind !== 'curve' || !item.text.trim()) continue;
      const from = number(item, 'from', -Infinity), to = number(item, 'to', Infinity);
      if (Number.isNaN(from) || Number.isNaN(to)) continue;
      if (!(from < to)) {
        fail(field(item, 'to'), '구간은 처음이 끝보다 작아야 합니다.');
        continue;
      }
      try {
        // An inequality is drawn as what bounds it, dashed where the bound itself is left out, and as a region.
        const area = math.inequality(item.text);
        (area ? area.bounds : [math.relation(item.text)]).forEach((part, k) => {
          const made = { ...part, item, from, to, colour: colour(item.index), dash: item.dash || !!part.strict, extra: k > 0 };
          if (made.kind === 'function') made.lines = math.polylines(made.fn, v.bounds, plot, from, to);
          else if (made.kind === 'implicit') made.lines = math.contour(made.fn, v.bounds, plot, from, to);
          else {
            // For a vertical line the interval runs along y, bottom to top.
            const low = Math.max(bottom, from), high = Math.min(top, to);
            made.lines = made.at >= left && made.at <= right && low < high ? [[[X(made.at), Y(low)], [X(made.at), Y(high)]]] : [];
          }
          curves.set(k ? item.id + '/' + k : item.id, made);
        });
        if (area) {
          // An interval cuts the region off where it cuts its bound off.
          const place = area.bounds[0].kind === 'vertical' ? (x, y) => y : x => x;
          const within = (x, y) => place(x, y) >= from && place(x, y) <= to ? area.measure(x, y) : NaN;
          regions.push({ measure: to - from < Infinity ? within : area.measure, colour: colour(item.index) });
        }
      } catch (error) {
        fail(field(item, 'text'), (item.index + 1) + '번 식 · ' + error.message);
      }
    }
    const points = [];
    for (const item of items) {
      if (item.kind !== 'point' || !(item.x + item.y).trim()) continue;
      const empty = key => (fail(field(item, key), '점의 좌표를 모두 입력하세요.'), NaN);
      const x = item.x.trim() ? number(item, 'x') : empty('x'), y = item.y.trim() ? number(item, 'y') : empty('y');
      if (x >= left && x <= right && y >= bottom && y <= top) points.push({ item, x: X(x), y: Y(y) });
    }
    const shades = [];
    for (const item of items) {
      if (item.kind !== 'shade' || item.a === item.b) continue;
      const sides = ['a', 'b'].map(key => item[key] === 'axis' ? { fn: () => 0, from: -Infinity, to: Infinity } : curves.get(item[key]));
      if (sides.some(side => !side)) continue;
      const other = sides.findIndex(side => side.kind && side.kind !== 'function');
      if (other >= 0) {
        fail(field(item, 'ab'[other]), '색칠은 y = f(x) 꼴의 식 사이에만 할 수 있습니다.');
        continue;
      }
      const gap = x => sides[0].fn(x) - sides[1].fn(x);
      const low = Math.max(left, sides[0].from, sides[1].from), high = Math.min(right, sides[0].to, sides[1].to);
      const met = math.crossings(gap, low, high);
      const from = number(item, 'from', met.length > 1 ? met[0] : low), to = number(item, 'to', met.length > 1 ? met.at(-1) : high);
      if (Number.isNaN(from) || Number.isNaN(to)) continue;
      shades.push({ item, sides, from: Math.max(low, from), to: Math.min(high, to), colour: sides[0].colour || sides[1].colour || ink });
    }
    const steps = ['xstep', 'ystep'].map((id, k) => {
      const input = find('#graph-' + id);
      if (!v.steps[k].trim()) return 0;
      try {
        const step = math.constant(v.steps[k]);
        if (step > 0) return step;
      } catch { /* Reported below. */ }
      fail(input, '눈금 간격은 0.5, 2, pi/2 같은 양수로 입력하세요.');
      return 0;
    });
    const plain = values => values.map(value => ({ value, text: String(value) }));
    const xs = v.pi && math.piTicks(left, right, w / (size * 2.8), steps[0])
      || plain(math.ticks(left, right, w / (size * 1.8), steps[0]));
    const ys = plain(math.ticks(bottom, top, h / (size * 1.5), steps[1]));

    // What a label has to keep clear of: both axes, every dashed line and the curves themselves.
    const obstacles = [];
    const along = (path, gap = 3) => {
      const length = Math.hypot(path[2] - path[0], path[3] - path[1]) || 1;
      for (let d = 0; d <= length; d += gap) {
        obstacles.push([path[0] + (path[2] - path[0]) * d / length, path[1] + (path[3] - path[1]) * d / length]);
      }
    };
    along([0, axisY, w, axisY]);
    along([axisX, 0, axisX, h]);
    const dashed = [];
    for (const made of v.asymptotes ? curves.values() : []) {
      if (made.kind !== 'function') continue;
      const found = math.asymptotes(made.fn, v.bounds, made.from, made.to);
      for (const x of found.vertical.map(X)) {
        if (!(hasY && Math.abs(x - axisX) < .6)) dashed.push({ path: [x, 0, x, h], tint: made.colour });
      }
      for (const y of found.horizontal.map(Y)) {
        if (y > 0 && y < h && !(hasX && Math.abs(y - axisY) < .6)) dashed.push({ path: [0, y, w, y], tint: made.colour });
      }
    }
    for (const { path } of dashed) along(path);
    for (const made of curves.values()) {
      made.dots = made.kind === 'vertical' ? [] : made.lines.flat();
      if (made.kind === 'vertical' && made.lines.length) {
        const [[x, low], [, high]] = made.lines[0];
        for (let y = low; y >= high; y -= 2) made.dots.push([x, y]);
      }
      for (const dot of made.dots) obstacles.push(dot);
    }
    const guides = [];
    for (const { item, x, y } of points) {
      if (!item.guide) continue;
      if (Math.abs(y - axisY) >= .5) guides.push([x, y, x, axisY]);
      if (Math.abs(x - axisX) >= .5) guides.push([x, y, axisX, y]);
    }
    for (const path of guides) along(path);

    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(plot.x, plot.y);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    const line = pen(ctx);
    if (v.grid) {
      const tint = v.mono ? '#cfcfcf' : '#d6dde5';
      for (const { value } of xs) line([X(value), 0, X(value), h], tint, .5);
      for (const { value } of ys) line([0, Y(value), w, Y(value)], tint, .5);
    }
    // Hatching in one of four directions, so that regions laid over each other can be told apart.
    const hatch = (turn, tint) => {
      const gap = size * .36, straight = gap / Math.SQRT2;
      if (turn % 4 === 0) for (let k = -h; k < w; k += gap) line([k, h, k + h, 0], tint, .45);
      else if (turn % 4 === 1) for (let k = -h; k < w; k += gap) line([k, 0, k + h, h], tint, .45);
      else if (turn % 4 === 2) for (let k = straight / 2; k < h; k += straight) line([0, k, w, k], tint, .45);
      else for (let k = straight / 2; k < w; k += straight) line([k, 0, k, h], tint, .45);
    };
    // The regions of the inequalities: what they share, or each of them.
    const [scope, style] = v.region.split('-');
    const groups = scope === 'each' ? regions.map(area => [area]) : regions.length ? [regions] : [];
    groups.forEach((group, turn) => {
      const measure = group.length === 1 ? group[0].measure
        : (x, y) => group.reduce((least, area) => Math.min(least, area.measure(x, y)), Infinity);
      const shapes = math.region(measure, v.bounds, plot, Math.max(1, Math.sqrt(w * h / 90000)));
      if (!shapes.length) return;
      ctx.save();
      ctx.beginPath();
      for (const shape of shapes) {
        ctx.moveTo(shape[0], shape[1]);
        for (let k = 2; k < shape.length; k += 2) ctx.lineTo(shape[k], shape[k + 1]);
        ctx.closePath();
      }
      const tint = v.mono ? ink : group[0].colour;
      if (style === 'hatch') {
        ctx.clip();
        hatch(turn, tint);
      } else {
        ctx.globalAlpha = v.mono ? .16 : .22;
        ctx.fillStyle = tint;
        ctx.fill();
      }
      ctx.restore();
    });
    for (const { item, sides, from, to, colour: tint } of shades) {
      if (!(from < to)) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      ctx.beginPath();
      // Between the two graphs wherever both are defined, piece by piece.
      const edge = y => Math.min(2 * h, Math.max(-h, Y(y)));
      let upper = [], lower = [];
      const close = () => {
        if (upper.length > 1) {
          ctx.moveTo(...upper[0]);
          for (const p of upper) ctx.lineTo(...p);
          for (const p of lower.reverse()) ctx.lineTo(...p);
          ctx.closePath();
        }
        upper = [];
        lower = [];
      };
      const count = Math.ceil((X(to) - X(from)) * 2);
      for (let k = 0; k <= count; k++) {
        const x = k === count ? to : from + (to - from) * k / count;
        const p = sides[0].fn(x), q = sides[1].fn(x);
        if (Number.isFinite(p) && Number.isFinite(q)) {
          upper.push([X(x), edge(p)]);
          lower.push([X(x), edge(q)]);
        } else close();
      }
      close();
      if (item.hatch) {
        ctx.clip();
        hatch(0, v.mono ? ink : tint);
      } else {
        ctx.globalAlpha = v.mono ? .16 : .22;
        ctx.fillStyle = tint;
        ctx.fill();
      }
      ctx.restore();
    }
    line([0, axisY, w + 8, axisY], ink, .75);
    line([axisX, h, axisX, -8], ink, .75);
    ctx.fillStyle = ink;
    const arrow = path => {
      ctx.beginPath();
      ctx.moveTo(path[0], path[1]);
      ctx.lineTo(path[2], path[3]);
      ctx.lineTo(path[4], path[5]);
      ctx.fill();
    };
    if (hasX) arrow([w + 10, axisY, w + 3.5, axisY - 2.6, w + 3.5, axisY + 2.6]);
    if (hasY) arrow([axisX, -10, axisX - 2.6, -3.5, axisX + 2.6, -3.5]);

    // Labels are placed now and painted last, each keeping clear of the ones before it.
    const taken = [], labels = [];
    const rectAt = (box, cx, cy) => [cx - box.w / 2, cy - (box.up + box.down) / 2, cx + box.w / 2, cy + (box.up + box.down) / 2];
    const free = rect => !taken.some(t => rect[0] < t[2] + 1 && rect[2] > t[0] - 1 && rect[1] < t[3] + 1 && rect[3] > t[1] - 1);
    const inside = rect => rect[0] >= 1 - plot.x && rect[1] >= 1 - plot.y && rect[2] <= W - plot.x - 1 && rect[3] <= H - plot.y - 1;
    const crowd = (rect, pad = 1) => {
      let count = 0;
      for (const [x, y] of obstacles) {
        if (x > rect[0] - pad && x < rect[2] + pad && y > rect[1] - pad && y < rect[3] + pad) count++;
      }
      return count;
    };
    function put(box, rect, tint = ink, item) {
      taken.push(rect);
      labels.push({ box, x: rect[0], y: rect[1] + box.up, tint });
      if (item) hits.push({ item, rect: [rect[0] + plot.x, rect[1] + plot.y, rect[2] + plot.x, rect[3] + plot.y] });
    }
    // The first place that fits with the least in its way; earlier places win a tie.
    function clearest(places) {
      let best, least = Infinity;
      for (const rect of places) {
        const count = inside(rect) && free(rect) ? crowd(rect) : Infinity;
        if (count < least) [best, least] = [rect, count];
      }
      return best;
    }
    const reach = size * .28;
    // A value belongs at its place on the axis, and steps aside where a curve runs through that place.
    const underX = (box, x, below = true) => {
      const y = axisY + (below ? 1 : -1) * (reach + (box.up + box.down) / 2), aside = box.w / 2 + 1.5;
      return [rectAt(box, x, y), rectAt(box, x - aside, y), rectAt(box, x + aside, y)];
    };
    const besideY = (box, y, left = true) => {
      // Left of the axis, or right of it when the paper ends there.
      const fits = axisX - reach - box.w >= 1 - plot.x;
      const x = axisX + (left && fits ? -1 : 1) * (reach + box.w / 2), aside = (box.up + box.down) / 2 + 1;
      return [rectAt(box, x, y), rectAt(box, x, y + aside), rectAt(box, x, y - aside)];
    };
    const written = new Set();
    const write = (key, box, places) => {
      const rect = !written.has(key) && clearest(places);
      if (rect) put(box, rect);
      written.add(key);
    };
    for (const { item, x, y } of points) {
      if (!item.guide) continue;
      // Under the axis for a point above it, and the other way round: its dashed line stays clear.
      const across = type(item.xText.trim() || item.x), up = type(item.yText.trim() || item.y);
      if (Math.abs(x - axisX) >= .5) write('x' + Math.round(x * 4), across, underX(across, x, y <= axisY + .5));
      if (Math.abs(y - axisY) >= .5) write('y' + Math.round(y * 4), up, besideY(up, y, x >= axisX - .5));
    }
    const marks = [];
    if (v.numbers) {
      for (const { value, text: source } of xs) {
        const x = X(value), box = type(source);
        if (Math.abs(x - x0) < .5) continue;
        marks.push([x, axisY - size * .2, x, axisY + size * .2]);
        if (!(hasY && Math.abs(x - axisX) < box.w / 2 + size * .6)) write('x' + Math.round(x * 4), box, underX(box, x));
      }
      for (const { value, text: source } of ys) {
        const y = Y(value), box = type(source);
        if (Math.abs(y - y0) < .5) continue;
        marks.push([axisX - size * .2, y, axisX + size * .2, y]);
        if (!(hasX && Math.abs(y - axisY) < size * 1.1)) write('y' + Math.round(y * 4), box, besideY(box, y));
      }
    }
    if (hasX && hasY) {
      const box = type('O'), dx = reach + box.w / 2, dy = reach + (box.up + box.down) / 2;
      const rect = clearest([[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([p, q]) => rectAt(box, x0 + p * dx, y0 + q * dy)));
      if (rect) put(box, rect);
    }
    if (v.names[0]) put(names[0], rectAt(names[0], w + 14 + names[0].w / 2, axisY));
    if (v.names[1]) {
      const half = names[1].w / 2;
      put(names[1], rectAt(names[1], Math.min(W - plot.x - half - 1, Math.max(half + 1 - plot.x, axisX)), -13 - (names[1].up + names[1].down) / 2));
    }

    for (const mark of marks) line(mark, ink, .6);
    for (const { path, tint } of dashed) line(path, tint, .7, [size * .34, size * .24]);
    for (const path of guides) line(path, ink, .55, [size * .2, size * .16]);
    for (const made of curves.values()) {
      ctx.strokeStyle = made.colour;
      ctx.lineWidth = 1.2;
      ctx.setLineDash(made.dash ? [size * .4, size * .26] : []);
      ctx.beginPath();
      for (const path of made.lines) {
        ctx.moveTo(...path[0]);
        for (const p of path) ctx.lineTo(...p);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const radius = size * .17;
    for (const { item, x, y } of points) {
      if (item.mark === 'none') continue;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = item.mark === 'open' ? '#fff' : ink;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = .8;
      ctx.stroke();
      taken.push([x - radius - 1, y - radius - 1, x + radius + 1, y + radius + 1]);
    }

    // A name goes beside one of its anchors, on the side with the least in the way, unless it was dragged.
    function settle(box, anchors, turns, gaps, item) {
      const half = [box.w / 2, (box.up + box.down) / 2];
      if (item.at) {
        const edge = [[1 - plot.x + half[0], W - plot.x - 1 - half[0]], [1 - plot.y + half[1], H - plot.y - 1 - half[1]]];
        return rectAt(box, ...[X(item.at[0]), Y(item.at[1])].map((n, k) => Math.min(edge[k][1], Math.max(edge[k][0], n))));
      }
      let best = rectAt(box, ...anchors[0]), least = Infinity;
      anchors.forEach(([ax, ay], rank) => gaps.forEach((gap, ring) => turns.forEach(([dx, dy], turn) => {
        const rect = rectAt(box, ax + dx * (half[0] + gap), ay + dy * (half[1] + gap));
        if (!inside(rect)) return;
        const cost = rank * 3 + ring * 2 + turn * .4 + (free(rect) ? 0 : 300) + crowd(rect, 2.5);
        if (cost < least) [best, least] = [rect, cost];
      })));
      return best;
    }
    for (const { item, x, y } of points) {
      if (!item.name.trim()) continue;
      const box = type(item.name, false), gap = item.mark === 'none' ? 1 : radius + 1;
      const turns = [[1, -1], [-1, -1], [1, 1], [-1, 1], [1, 0], [-1, 0], [0, -1], [0, 1]];
      put(box, settle(box, [[x, y]], turns, [gap, gap + size * .4], item), ink, item);
    }
    for (const made of curves.values()) {
      if (made.extra || !made.item.label.trim() || !made.dots.length) continue;
      const box = type(made.item.label);
      // Prefer the far end of the curve, where a textbook writes its name.
      const anchors = [.93, .82, .7, .55, .4, .25, .1].map(part => made.dots[Math.floor(part * (made.dots.length - 1))]);
      const turns = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 1], [-1, -1], [-1, 1]];
      put(box, settle(box, anchors, turns, [3, 3 + size * .5], made.item), made.colour, made.item);
    }
    print(ctx, labels, size);
    return { problems, W, H };
  }

  function render() {
    cancelAnimationFrame(pending);
    for (const input of all('[aria-invalid]')) input.removeAttribute('aria-invalid');
    // The height is the teacher's, except where the figure sets it: a number line, or equal units on both axes.
    const height = find('#graph-height'), lock = mode === 'line' || mode === 'plane' && find('#graph-lock').checked;
    if (locked && !lock) height.value = ownHeight;
    locked = lock;
    for (const id of ['from', 'to', 'linestep', 'linenumbers']) find('#graph-' + id).disabled = !find('#graph-scale').checked;
    const { fatal, problems = [], W, H, note } = draw();
    const message = fatal || problems[0] || '';
    const warning = find('#graph-warning');
    warning.textContent = message;
    warning.hidden = !message;
    canvas.hidden = !!fatal;
    for (const button of all('.graph-actions button')) button.disabled = !!message;
    height.disabled = lock;
    if (lock && !fatal) height.value = Math.round(H * 25.4 / 96);
    find('#graph-note').textContent = fatal ? '' : '인쇄 크기 ' + Math.round(W * 25.4 / 96) + ' × ' + Math.round(H * 25.4 / 96) + ' mm';
    if (mode !== 'plane') readout.textContent = note || '';
    canvas.setAttribute('aria-label', { plane: '좌표평면 ', line: '수직선 ', stat: '도수분포 그래프 ', shape: '도형 ' }[mode]
      + (mode === 'shape' ? find('[data-preset][data-for="shape"][aria-current]')?.textContent || ''
        : items.map(item => item.text || item.values || '').filter(Boolean).join(', ')));
    return !message;
  }
  const later = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(render);
  };

  // Numbers, colours and the choices of a shade follow the list.
  function describe() {
    const curves = items.filter(item => ['curve', 'range', 'data'].includes(item.kind));
    curves.forEach((item, index) => {
      item.index = index;
      item.row.querySelector('.graph-tag').textContent = index + 1;
      item.row.style.setProperty('--curve', mode === 'plane' ? colour(index) : ink);
    });
    for (const item of items) {
      if (item.kind !== 'shade') continue;
      for (const key of ['a', 'b']) {
        const select = field(item, key);
        select.replaceChildren(new Option('x축', 'axis'),
          ...curves.map((made, index) => new Option((index + 1) + '번 ' + made.text.trim().slice(0, 16), made.id)));
        if (!curves.some(made => made.id === item[key])) item[key] = 'axis';
        select.value = item[key];
      }
    }
    const full = items.length >= (mode === 'stat' ? 3 : 14);
    for (const button of all('[data-add]')) button.disabled = full;
  }

  function rebuild() {
    const list = find('#graph-items');
    list.replaceChildren();
    for (const item of items) {
      const row = item.row = document.createElement('div');
      row.className = 'graph-row';
      row.dataset.kind = item.kind;
      row.innerHTML = templates[item.kind];
      row.item = item;
      list.append(row);
    }
    describe();
    for (const item of items) {
      for (const input of item.row.querySelectorAll('[data-key]')) {
        if (input.type === 'checkbox') input.checked = item[input.dataset.key];
        else input.value = item[input.dataset.key];
      }
    }
    list.firstElementChild?.classList.add('active');
  }

  function activate(row) {
    for (const other of all('.graph-row.active')) other.classList.toggle('active', other === row);
    row.classList.add('active');
  }

  function setRange(bounds) {
    if (!math.validRange(bounds)) return;
    limits.forEach((input, index) => { input.value = +bounds[index].toPrecision(10); });
    render();
  }

  // The example the figure started from stays marked.
  function chosen() {
    for (const button of all('[data-preset]')) {
      if (button.dataset.for === mode && +button.dataset.preset === selected) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }
  function preset(i) {
    selected = i;
    chosen();
    if (mode === 'stat' || mode === 'shape') {
      const [, list, more] = (mode === 'stat' ? statPresets : shapePresets)[i];
      items = list.map(item => ({ ...item, id: String(++serial) }));
      if (more) {
        find('#graph-start').value = more.start;
        find('#graph-class').value = more.width;
        find('#graph-statstep').value = '';
        find('#graph-chart').value = more.chart;
        find('#graph-xname').value = more.names[0];
        find('#graph-yname').value = more.names[1];
      }
      rebuild();
      render();
      return;
    }
    if (mode === 'line') {
      const [, list, more] = linePresets[i];
      items = list.map(item => ({ ...item, id: String(++serial) }));
      const set = { scale: false, span: [-5, 5], step: '', numbers: false, name: 'x', ...more };
      find('#graph-scale').checked = set.scale;
      find('#graph-linenumbers').checked = set.numbers;
      find('#graph-linestep').value = set.step;
      find('#graph-from').value = set.span[0];
      find('#graph-to').value = set.span[1];
      find('#graph-xname').value = set.name;
      rebuild();
      render();
      return;
    }
    const [, list, bounds, more] = presets[i];
    items = list.map(item => ({ ...item, id: String(++serial) }));
    const curves = items.filter(item => item.kind === 'curve');
    for (const item of items) {
      if (item.kind === 'shade') for (const key of ['a', 'b']) item[key] = curves[item[key]]?.id ?? 'axis';
    }
    const set = { grid: false, numbers: false, pi: false, lock: false, asymptotes: true, names: ['x', 'y'], steps: ['', ''], ...more };
    for (const key of ['grid', 'numbers', 'pi', 'lock', 'asymptotes']) find('#graph-' + key).checked = set[key];
    ['x', 'y'].forEach((axis, k) => {
      find('#graph-' + axis + 'name').value = set.names[k];
      find('#graph-' + axis + 'step').value = set.steps[k];
    });
    rebuild();
    setRange(bounds);
  }

  for (const button of all('[data-preset]')) button.onclick = () => preset(+button.dataset.preset);
  function setMode(next) {
    if (next === mode) return;
    kept[mode] = { items, selected, names: [find('#graph-xname').value, find('#graph-yname').value] };
    mode = page.dataset.mode = next;
    for (const button of all('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    readout.textContent = mode === 'plane' ? hint : '';
    if (!kept[mode]) return preset(0);
    ({ items, selected } = kept[mode]);
    chosen();
    [find('#graph-xname').value, find('#graph-yname').value] = kept[mode].names;
    rebuild();
    render();
  }
  for (const button of all('[data-mode]')) button.onclick = () => setMode(button.dataset.mode);
  const editor = find('.graph-editor');
  editor.addEventListener('input', event => {
    if (event.target.id === 'graph-height') ownHeight = event.target.value;
    // Another kind of figure chosen in the row is no longer the example's.
    if (event.target.dataset.key === 'form') find('[data-preset][aria-current]')?.removeAttribute('aria-current');
    for (const item of items) {
      for (const input of item.row.querySelectorAll('[data-key]')) {
        item[input.dataset.key] = input.type === 'checkbox' ? input.checked : input.value;
      }
    }
    describe();
    later();
  });
  editor.addEventListener('focusin', event => {
    const row = event.target.closest('.graph-row');
    if (row) activate(row);
  });
  editor.addEventListener('click', event => {
    const button = event.target.closest('button');
    const item = button?.closest('.graph-row')?.item;
    if (button?.dataset.add) {
      const made = {
        curve: curve(''), point: point('', '', { mark: 'dot' }), shade: shade('axis', 'axis'), range: range(''), mark: mark(''),
        data: data('')
      }[button.dataset.add];
      if (made.kind === 'shade') {
        // The usual wish: under the first graph of a function, or between the first two.
        const ids = items.filter(other => {
          try {
            return other.kind === 'curve' && math.relation(other.text).kind === 'function';
          } catch {
            return false;
          }
        }).map(other => other.id);
        [made.a, made.b] = [ids[0] ?? 'axis', ids[1] ?? 'axis'];
      }
      items.push({ ...made, id: String(++serial) });
      rebuild();
      activate(items.at(-1).row);
      items.at(-1).row.querySelector('input, select').focus();
      render();
    } else if (item && 'remove' in button.dataset) {
      const at = items.indexOf(item);
      items.splice(at, 1);
      rebuild();
      const next = items[Math.min(at, items.length - 1)];
      if (next) {
        activate(next.row);
        next.row.querySelector('input, select').focus();
      }
      render();
    } else if (item && 'fill' in button.dataset) {
      item.label = field(item, 'label').value = /[=<>≤≥]/.test(item.text) ? item.text.trim() : 'y=' + item.text.trim();
      delete item.at;
      render();
    }
  });
  find('#graph-reset').onclick = () => setRange(presets[selected][2]);
  function zoom(factor) {
    const [left, right, bottom, top] = view().bounds;
    const dx = (right - left) * (1 - factor) / 2;
    const dy = (top - bottom) * (1 - factor) / 2;
    setRange([left + dx, right - dx, bottom + dy, top - dy]);
  }
  find('#graph-plus').onclick = () => zoom(.5);
  find('#graph-minus').onclick = () => zoom(2);

  const readout = find('#graph-point'), hint = readout.textContent;
  // Canvas pixels of the figure, and the same place as a share of the plot.
  function position(event) {
    const box = canvas.getBoundingClientRect();
    const at = [(event.clientX - box.left) * shown.W / box.width, (event.clientY - box.top) * shown.H / box.height];
    return { at, share: [(at[0] - shown.plot.x) / shown.plot.w, 1 - (at[1] - shown.plot.y) / shown.plot.h] };
  }
  const labelAt = at => hits.findLast(({ rect }) => at[0] >= rect[0] && at[0] <= rect[2] && at[1] >= rect[1] && at[1] <= rect[3]);
  canvas.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary || !shown || mode !== 'plane') return;
    canvas.setPointerCapture(event.pointerId);
    const { at, share } = position(event), label = labelAt(at);
    dragging = label
      ? { item: label.item, grab: [at[0] - (label.rect[0] + label.rect[2]) / 2, at[1] - (label.rect[1] + label.rect[3]) / 2] }
      : { start: share, bounds: view().bounds };
  };
  canvas.onpointermove = event => {
    if (!event.isPrimary || !shown || mode !== 'plane') return;
    const { at, share } = position(event);
    const [left, right, bottom, top] = shown.bounds;
    const place = uv => [left + uv[0] * (right - left), bottom + uv[1] * (top - bottom)];
    if (dragging?.item) {
      const { plot } = shown, centre = [at[0] - dragging.grab[0], at[1] - dragging.grab[1]];
      dragging.item.at = place([(centre[0] - plot.x) / plot.w, 1 - (centre[1] - plot.y) / plot.h]);
      later();
    } else if (dragging) {
      const { start, bounds } = dragging;
      const delta = start.map((s, i) => (s - share[i]) * (bounds[2 * i + 1] - bounds[2 * i]));
      setRange(bounds.map((n, i) => +((n + delta[Math.floor(i / 2)]).toFixed(5))));
    }
    canvas.style.cursor = labelAt(at) || dragging?.item ? 'move' : '';
    readout.textContent = share.every(n => n >= 0 && n <= 1)
      ? 'x = ' + place(share)[0].toFixed(2) + '　y = ' + place(share)[1].toFixed(2) : hint;
  };
  canvas.onlostpointercapture = () => { dragging = undefined; };
  canvas.onpointerleave = () => {
    if (mode === 'plane') readout.textContent = hint;
  };
  canvas.ondblclick = event => {
    const label = shown && mode === 'plane' && labelAt(position(event).at);
    if (!label) return;
    delete label.item.at;
    render();
  };

  async function save(kind) {
    if (!render()) return;
    const { W, H, dpi } = shown;
    const png = new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png');
    }).then(async blob => math.withDensity(new Uint8Array(await blob.arrayBuffer()), dpi));
    const file = png.then(bytes => new Blob([bytes], { type: 'image/png' }));
    try {
      if (kind === 'copy' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
          notify('그래프 이미지를 복사했습니다.');
          return;
        } catch { /* Offer the same graph as a PNG below. */ }
      }
      if (kind === 'insert') {
        await window.insertWorksheetGraph({ png: await png, width: W, height: H });
      } else {
        downloadBlob(await file, 'graph.png');
        notify(kind === 'copy' ? '복사가 차단되어 PNG 파일로 저장합니다.' : '그래프를 PNG 파일로 저장합니다.');
      }
    } catch {
      notify('그래프를 내보내지 못했습니다. 다시 시도하세요.');
    }
  }
  find('#graph-copy').onclick = () => save('copy');
  find('#graph-save').onclick = () => save('file');
  find('#graph-insert').onclick = () => save('insert');
  // Keep the large print canvas unallocated until this tab is first opened.
  if (page.hidden) {
    const firstShow = new MutationObserver(() => {
      if (page.hidden) return;
      firstShow.disconnect();
      preset(0);
    });
    firstShow.observe(page, { attributes: true, attributeFilter: ['hidden'] });
  } else preset(0);
})();
