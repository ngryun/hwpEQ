// rhwp is comparatively large. Load the local bundle on the first object export only.
const hwpEquation = (() => {
  let loading;
  function engine() {
    if (window.rhwp) return window.rhwp.ready();
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'vendor/rhwp/rhwp.min.js';
        script.onload = () => window.rhwp ? resolve(window.rhwp.ready()) : reject(new Error('rhwp'));
        script.onerror = () => reject(new Error('rhwp'));
        document.head.appendChild(script);
      }).finally(() => { loading = undefined; });
    }
    return loading;
  }

  // The HTML clipboard interop format is distinct from HWP/HWPX file bytes.
  // Field names follow rhwp's hwpjson reader and its issue_9172 Hangul fixtures.
  // A single inline EQED control, without section breaks or page settings.
  function clipboardHTML(p) {
    const ref = n => String(n).padStart(24, '0');
    const [para, equation, border, char, tab, format, normal] = [1, 2, 3, 4, 5, 6, 7].map(ref);
    const textStyle = {
      id: 0, he: 1000, tc: 0, sc: 4294967295, bf: border, us: 1, ss: 1
    };
    for (let i = 1; i <= 7; i++) {
      textStyle['f' + i] = '함초롬바탕';
      textStyle['t' + i] = 1;
      textStyle['r' + i] = textStyle['e' + i] = 100;
      textStyle['s' + i] = textStyle['o' + i] = 0;
    }
    const control = { cc: 11, ci: 0x65716564 }; // 'eqed'
    const model = {
      documentPr: {
        di: '', dp: { dn: '', ta: 1, d1: 5, d2: 1, dv: 0, dr: 1, do: 1, vj: '1.1', an: 'hwpEQ' },
        dis: false, ds: { la: 'ko' }
      },
      dh: { do: { pa: 1, fo: 1, en: 1, pi: 1, tb: 1, eq: 1 }, fo: [], cd: { tp: 0, lc: {} }, ld: { pa: '', pi: true, fo: false } },
      bf: { [border]: { id: 1, lt: 0, rt: 0, tt: 0, bbt: 0, dt: 1, fi: {} } },
      cp: { [char]: textStyle },
      tp: { [tab]: { id: 0, al: false, ar: false, tp: [] } },
      nu: {}, bu: {},
      pp: { [format]: { id: 0, tp: tab, kn: true, st: true, lt: 0, lv: 160, bf: border } },
      st: { [normal]: { id: 0, ty: 0, na: '바탕글', en: 'Normal', pp: format, cp: char, ns: normal, li: 1042, lf: false } },
      mp: {},
      ro: {
        hp: para,
        [para]: { np: '', id: 0, pp: format, si: normal, bf: 0, ru: [
          { cp: char, ch: [{ ...control, co: equation }, { t: '' }] }
        ] }
      },
      sl: {},
      cs: { [equation]: {
        ...control, id: p.instanceId, zo: 0, nt: 3, tw: 1, tf: 0, lo: false,
        swi: p.width, she: p.height, swr: 4, shr: 2, spr: false,
        pta: true, pal: false, pvr: 2, phr: 3, pva: 0, ph1: 0, pvo: 0, ph2: 0,
        pfw: true, pao: false, pha: false, ole: 56, ori: 56, oto: 0, obo: 0, ca: {}, sc: '수식입니다.',
        eq: { ve: 'Equation Version 60', bl: p.baseline, tc: 0, bu: p.fontSize, lm: false, fn: 'HancomEQN', pi: '', sc: p.script }
      } },
      bi: [], bidt: {}
    };
    // ASCII keeps the byte length exact. No user input can terminate the comment.
    const json = JSON.stringify(model).replace(/--/g, '\\u002d\\u002d')
      .replace(/[<>&\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    return '<div id="hwpEditorBoardContent" class="hwp_editor_board_content" data-hjsonver="1.0" data-jsonlen="' +
      json.length + '"><!--[data-hwpjson]' + json + '--></div>';
  }

  async function create(source, asFile) {
    const HwpDocument = await engine();
    const doc = HwpDocument.createEmpty();
    try {
      doc.createBlankDocument();
      const result = JSON.parse(doc.insertEquation(0, 0, 0, source, 1100, 0));
      if (!result.ok) throw new Error('insertEquation');
      const p = JSON.parse(doc.getEquationProperties(0, 0, result.controlIdx, -1, -1));
      if (p.script !== source || !p.treatAsChar || !(p.width > 0 && p.height > 0)) {
        throw new Error('Invalid equation');
      }
      if (asFile) return new Blob([doc.exportHwpx()], { type: 'application/hwp+zip' });
      return new Blob([clipboardHTML(p)], { type: 'text/html' });
    } finally {
      doc.free();
    }
  }
  return { create };
})();
