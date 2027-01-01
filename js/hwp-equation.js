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
  // Keep the destination page settings. Only the paragraph chain and its
  // inline controls are copied, without section or column definitions.
  function documentJson(rows) {
    const ref = n => String(n).padStart(24, '0');
    const [border, char, tab, format, normal] = [1, 2, 3, 4, 5].map(ref);
    const firstParagraph = 6;
    const textStyle = {
      id: 0, he: 1000, tc: 0, sc: 4294967295, bf: border, us: 1, ss: 1
    };
    for (let i = 1; i <= 7; i++) {
      textStyle['f' + i] = '함초롬바탕';
      textStyle['t' + i] = 1;
      textStyle['r' + i] = textStyle['e' + i] = 100;
      textStyle['s' + i] = textStyle['o' + i] = 0;
    }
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
      ro: { hp: ref(firstParagraph) }, sl: {}, cs: {}, bi: [], bidt: {}
    };
    let zOrder = 0;
    rows.forEach((runs, index) => {
      const ch = [];
      for (const run of runs) {
        if (run.text !== undefined) {
          ch.push({ t: run.text });
          continue;
        }
        const co = ref(firstParagraph + rows.length + zOrder);
        const control = { cc: 11, ci: run.png ? 0x67736f20 : 0x65716564 }; // 'gso ' / 'eqed'
        ch.push({ ...control, co });
        const obj = model.cs[co] = {
          ...control, id: run.instanceId + zOrder, zo: zOrder, nt: run.png ? 1 : 3,
          tw: 1, tf: 0, lo: false, swi: run.width, she: run.height, swr: 4, shr: 2, spr: false,
          pta: true, pal: false, pvr: 2, phr: 3, pva: 0, ph1: 0, pvo: 0, ph2: 0,
          pfw: true, pao: false, pha: false, ole: run.png ? 0 : 56, ori: run.png ? 0 : 56,
          oto: 0, obo: 0, ca: {}, sc: run.png ? '함수 그래프' : '수식입니다.'
        };
        zOrder++;
        if (run.png) {
          const file = co + '.png';
          model.bi.push({ ty: 'image/png', sr: file });
          model.bidt[file] = encodePng(run.png);
          obj.rc = pictureRecord(obj, file);
        } else {
          obj.eq = { ve: 'Equation Version 60', bl: run.baseline, tc: 0, bu: run.fontSize,
            lm: false, fn: 'HancomEQN', pi: '', sc: run.script };
        }
      }
      if (!ch.length || ch.at(-1).co) ch.push({ t: '' });
      model.ro[ref(firstParagraph + index)] = {
        np: index + 1 < rows.length ? ref(firstParagraph + index + 1) : '',
        id: index, pp: format, si: normal, bf: 0, ru: [{ cp: char, ch }]
      };
    });
    // ASCII keeps the byte length exact. No user input can terminate the comment.
    return JSON.stringify(model).replace(/--/g, '\\u002d\\u002d')
      .replace(/[<>&\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  }

  function clipboardHTML(json) {
    return '<div id="hwpEditorBoardContent" class="hwp_editor_board_content" data-hjsonver="1.0" data-jsonlen="' +
      json.length + '"><!--[data-hwpjson]' + json + '--></div>';
  }

  function encodePng(bytes) {
    if (bytes.toBase64) return bytes.toBase64();
    let raw = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(raw);
  }

  function pictureRecord({ swi: width, she: height, id }, file) {
    const identity = { e1: 1, e2: 0, e3: 0, e4: 0, e5: 1, e6: 0 };
    return {
      cc: 11, ci: 0x24706963, hr: '', gl: 0, ii: id, ox: 0, oy: 0,
      ow: width, oh: height, cw: width, ch: height, fh: false, fv: false, ra: 0,
      rcx: Math.floor(width / 2), rcy: Math.floor(height / 2), rc: false, ri: true,
      in: { ma: false, rb: false, tm: identity, re: [{ sm: identity, ro: identity }] },
      re: false, ls: {}, iw: width, ih: height,
      ix0: 0, iy0: 0, ix1: width, iy1: 0, ix2: width, iy2: height, ix3: 0, iy3: height,
      il: 0, ir: width, it: 0, ib: height, ml: 0, mr: 0, mt: 0, mb: 0,
      img: { br: 0, co: 0, ef: 0, al: 0, ie: true, bi: file },
      ef: { sh: {}, gl: {}, se: {}, re: {} }
    };
  }

  function checked(result) {
    const parsed = JSON.parse(result);
    if (!parsed.ok) throw new Error('Could not insert HWP content');
    return parsed;
  }

  function graph({ png, width, height }) {
    if (!png.byteLength || !Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new Error('Invalid graph');
    }
    // 7,200 HWP units per inch at 96 CSS px/in. Fit inside the default A4 body.
    const scale = Math.min(75, 40000 / width, 60000 / height);
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    return { png, width: w, height: h, instanceId: 0x20000001 };
  }

  // Reuse the blank paragraph for measurement, so rhwp doesn't reflow an
  // entire worksheet for every equation. Assign unique ids in documentJson.
  function measure(doc, script, fontSize) {
    const { controlIdx } = checked(doc.insertEquation(0, 0, 0, script, fontSize, 0));
    const p = JSON.parse(doc.getEquationProperties(0, 0, controlIdx, -1, -1));
    checked(doc.deleteEquationControl(0, 0, controlIdx));
    if (p.script !== script || !p.treatAsChar || !(p.width > 0 && p.height > 0)) {
      throw new Error('Invalid equation');
    }
    return p;
  }

  async function createDocument(rows, asFile, size = 11) {
    if (!rows.length || !Number.isFinite(size) || size < 9 || size > 20) throw new Error('Invalid worksheet');
    const HwpDocument = await engine();
    const doc = HwpDocument.createEmpty();
    try {
      doc.createBlankDocument();
      const paragraphs = rows.map(runs => runs.map(run => {
        if (typeof run.text === 'string') return run;
        if (run.png) return graph(run);
        if (!run.hwp) throw new Error('Missing equation');
        return measure(doc, run.hwp, Math.round(size * 100));
      }));
      // Serialize the exact same control sequence for both formats. Inserting
      // text and controls separately can shift equations after adjacent text.
      const json = documentJson(paragraphs);
      if (!asFile) return new Blob([clipboardHTML(json)], { type: 'text/html' });
      checked(doc.pasteHwpJson(0, 0, 0, json));
      return new Blob([doc.exportHwpx()], { type: 'application/hwp+zip' });
    } finally {
      doc.free();
    }
  }

  function create(source, asFile, size = 11) {
    return createDocument([[{ hwp: source }]], asFile, size);
  }
  return { create, createDocument };
})();
