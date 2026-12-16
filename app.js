(function () {
  'use strict';
  const E = window.AKIEngine;
  const M = E.prepare(window.AKI_MODEL);
  const FI = Object.fromEntries(M.features.map((f, i) => [f, i]));
  const OPS = M.meta.operating_points;
  let OP = OPS[0];
  let CUT = OP.threshold;
  const DR = M.meta.daily_rate;
  const K = 8;
  const NSLOT = 8;

  const DIP = ['−', '±', '1+', '2+', '3+', '4+'];
  const HPF = ['<1', '1–4', '5–9', '10–29', '30–99', '>100'];
  const INJURY = ['복부·골반', '발', '손', '머리', '아래팔', '종아리', '목', '흉부', '위팔', '넓적다리', '미상'];
  const DEPT = [[18, 'OS', '정형외과'], [16, 'NS', '신경외과'], [0, 'CS', '흉부외과'], [5, 'GS', '외과'],
    [20, 'PS', '성형외과'], [14, 'MS', ''], [3, 'ER', '응급의학과'], [2, 'EN', '이비인후과'], [4, 'EY', '안과'],
    [23, 'UR', '비뇨의학과'], [15, 'NR', '신경과'], [6, 'IC', '순환기내과'], [7, 'IE', '내분비내과'],
    [8, 'IG', '소화기내과'], [9, 'IH', '혈액종양내과'], [10, 'II', '감염내과'], [12, 'IN', '신장내과'],
    [13, 'IP', '호흡기내과'], [21, 'PY', '정신건강의학과']];

  const NAME = {
    'Creatinine': 'In-hospital creatinine', 'base creatinine': 'Baseline creatinine',
    'Protein': 'Urine protein', 'Occult blood': 'Urine occult blood', 'SG': 'Urine SG',
    'Micro-RBC': 'Urine RBC', 'Micro-WBC': 'Urine WBC', 'Squamous cell': 'Urine squamous cells',
    'Renal epitherial cells': 'Urine renal epithelial cells', 'Bilirubin': 'Total bilirubin',
    'Procalcitonine': 'Procalcitonin', 'Latctate': 'Lactate', 'BloodGas pH(POCT)': 'Arterial pH',
    'BloodGas HCO3-(POCT)': 'Bicarbonate', 'BloodGas tCO2(POCT)': 'Total CO₂',
    'Diabetes mellitus': 'Diabetes mellitus', 'age': 'Age', 'sex': 'Sex', 'dpt': 'Admitting department',
    'ICU': 'ICU admission', 'injury': 'Injury site', 'record_num': 'Hospital day',
    'AAPs': 'Acetaminophen', 'AGs': 'Aminoglycosides', 'BBs': 'β-blockers', 'CCBs': 'Ca channel blockers',
    'IVvanco': 'IV vancomycin', 'Ksparing_diuretics': 'K-sparing diuretics', 'NEs': 'Norepinephrine',
    'NSAIDs': 'NSAIDs', 'RASi': 'RAS inhibitors', 'RBC': 'RBC transfusion', 'acyclovirs': 'Acyclovir',
    'carbapenems': 'Carbapenems', 'cepha': 'Cephalosporins', 'colistin': 'Colistin', 'colloids': 'Colloids (HES)',
    'dobutamine': 'Dobutamine', 'dopa': 'Dopamine', 'fibrates': 'Fibrates', 'loop_diuretics': 'Loop diuretics',
    'mannitol': 'Mannitol', 'penicillins': 'Penicillins', 'statins': 'Statins', 'thiazides': 'Thiazides',
    'vasopressin': 'Vasopressin',
  };
  const nm = f => NAME[f] || f;

  const num = (k, label, unit, step, extra) => Object.assign({ k, label, unit, step, type: 'num' }, extra || {});
  const GROUPS = [
    { id: 'pt', title: '환자·외상 정보', fields: [
      num('age', '나이', '세', 1, { req: true, lo: 18, hi: 90, loMsg: '학습 대상은 18–90세' }),
      { k: 'sex', label: '성별', type: 'seg', opts: [[0, '남'], [1, '여']], req: true },
      num('ISS', 'ISS', '점', 1, { req: true, hint: 'Injury Severity Score' }),
      { k: 'injury', label: '주 손상 부위', type: 'sel', opts: INJURY.map((n, i) => [i, n]), req: true },
      { k: 'dpt', label: '입원 진료과', type: 'sel', opts: DEPT.map(([v, c, n]) => [v, n ? `${c} · ${n}` : c]), req: true },
      { k: 'record_num', label: '입원 일차', type: 'sel', opts: [0, 1, 2, 3, 4, 5, 6, 7].map(d => [d, d === 0 ? '0일차 (입원 당일)' : `${d}일차`]), req: true },
      { k: 'Diabetes mellitus', label: '당뇨', type: 'seg', opts: [[0, '없음'], [1, '있음']], req: true },
      { k: 'ICU', label: '입원 시 ICU', type: 'seg', opts: [[0, '아니오'], [1, '예']], req: true },
    ] },
    { id: 'cr', title: '신기능', fields: [
      num('base creatinine', 'Baseline creatinine', 'mg/dL', 0.01, { req: true, hint: '입원 24시간 내 첫 측정값', hiHard: 4.0, hiMsg: '학습 제외 기준(≥ 4.0)' }),
      num('Creatinine', 'In-hospital creatinine', 'mg/dL', 0.01, { req: true, hint: '해당 일 기준 가장 최근 측정값' }),
    ] },
    { id: 'blood', title: '혈액 검사', lab: true, fields: [
      num('WBC', 'WBC', '×10³/µL', 0.1, { rec: true }), num('Hemoglobin', 'Hemoglobin', 'g/dL', 0.1, { rec: true }),
      num('Platelet', 'Platelet', '×10³/µL', 1, { rec: true }),
      num('Chloride', 'Chloride', 'mEq/L', 1, { rec: true }),
      num('BloodGas tCO2(POCT)', 'tCO₂', 'mEq/L', 0.1, { hint: 'ABGA(POCT) 측정값' }),
      num('Albumin', 'Albumin', 'g/dL', 0.1, { rec: true }),
      num('Bilirubin', 'Total bilirubin', 'mg/dL', 0.01), num('CK', 'CK', 'IU/L', 1), num('LDH', 'LDH', 'U/L', 1),
      num('Latctate', 'Lactate', 'mmol/L', 0.1), num('D-dimer', 'D-dimer', 'ng/mL FEU', 1),
      num('CRP', 'CRP', 'mg/dL', 0.01, { rec: true }),
      num('Procalcitonine', 'Procalcitonin', 'ng/mL', 0.01),
    ] },
    { id: 'abga', title: '동맥혈 가스', lab: true, fields: [
      num('BloodGas pH(POCT)', 'pH', '', 0.01), num('BloodGas HCO3-(POCT)', 'HCO₃⁻', 'mEq/L', 0.1),
    ] },
    { id: 'urine', title: '소변 검사', lab: true, fields: [
      { k: 'Protein', label: 'Protein (dipstick)', type: 'sel', opts: DIP.map((s, i) => [i, s]), na: true },
      { k: 'Occult blood', label: 'Occult blood (dipstick)', type: 'sel', opts: DIP.map((s, i) => [i, s]), na: true },
      { k: 'Micro-RBC', label: 'RBC', unit: '/HPF', type: 'sel', opts: HPF.map((s, i) => [i, s]), na: true },
      { k: 'Micro-WBC', label: 'WBC', unit: '/HPF', type: 'sel', opts: HPF.map((s, i) => [i, s]), na: true },
      { k: 'Squamous cell', label: 'Squamous cells', unit: '/HPF', type: 'sel', opts: HPF.map((s, i) => [i, s]), na: true },
      num('SG', 'Specific gravity', '', 0.001),
      { k: 'Renal epitherial cells', label: 'Renal epithelial cells', type: 'sel', opts: [[0, '없음'], [1, '있음']], na: true },
    ] },
  ];
  const DRUGS = [
    ['항생제·항바이러스제', ['IVvanco', 'AGs', 'colistin', 'carbapenems', 'cepha', 'penicillins', 'acyclovirs']],
    ['승압제·강심제', ['NEs', 'vasopressin', 'dopa', 'dobutamine']],
    ['이뇨제', ['loop_diuretics', 'thiazides', 'Ksparing_diuretics', 'mannitol']],
    ['심혈관·기타', ['RASi', 'BBs', 'CCBs', 'statins', 'fibrates', 'NSAIDs', 'AAPs']],
    ['수액·수혈', ['colloids', 'RBC']],
  ];
  const ALLF = GROUPS.flatMap(g => g.fields);
  const FIELD = Object.fromEntries(ALLF.map(f => [f.k, f]));
  const REQ = ALLF.filter(f => f.req).map(f => f.k);
  const DRUGK = new Set(DRUGS.flatMap(([, ks]) => ks));
  const uncovered = M.features.filter(f => !FIELD[f] && !DRUGK.has(f));
  if (uncovered.length) console.error('입력란 없는 변수:', uncovered);

  const st = M.stats;
  const med = k => st[k].median;
  const EXAMPLES = {
    typical: {
      label: '예시 A · 학습 데이터 중앙값',
      v: Object.assign(
        Object.fromEntries(M.features.map(f => [f, 0])),
        { age: 59, sex: 0, ISS: 9, injury: 3, dpt: 18, record_num: 2, 'Diabetes mellitus': 0, ICU: 0,
          'base creatinine': 0.8, Creatinine: 0.8, 'Renal epitherial cells': NaN },
        Object.fromEntries(['WBC', 'Hemoglobin', 'Platelet', 'Chloride', 'CRP', 'Albumin', 'Bilirubin', 'CK', 'LDH',
          'Latctate', 'D-dimer', 'BloodGas pH(POCT)', 'BloodGas HCO3-(POCT)', 'BloodGas tCO2(POCT)', 'SG',
          'Protein', 'Occult blood', 'Micro-RBC', 'Micro-WBC', 'Squamous cell'].map(k => [k, med(k)])),
        { Procalcitonine: NaN }),
    },
    high: {
      label: '예시 B · 가상 고위험 환자',
      v: Object.assign(Object.fromEntries(M.features.map(f => [f, 0])), {
        age: 78, sex: 0, ISS: 34, injury: 0, dpt: 5, record_num: 3, 'Diabetes mellitus': 1, ICU: 1,
        'base creatinine': 1.0, Creatinine: 1.24, WBC: 16.2, Hemoglobin: 8.4, Platelet: 92, Chloride: 110,
        CRP: 18.5, Albumin: 2.5, Bilirubin: 1.9, CK: 4800, LDH: 690, Latctate: 4.1, 'D-dimer': 32000,
        Procalcitonine: 6.2, 'BloodGas pH(POCT)': 7.29, 'BloodGas HCO3-(POCT)': 18.2, 'BloodGas tCO2(POCT)': 19.1,
        Protein: 2, 'Occult blood': 3, 'Micro-RBC': 4, 'Micro-WBC': 2, 'Squamous cell': 0, SG: 1.026,
        'Renal epitherial cells': NaN,
        IVvanco: 1, cepha: 1, NEs: 1, loop_diuretics: 1, colloids: 1, RBC: 1,
      }),
    },
  };

  const state = {};
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [a, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (a === 'class') el.className = v; else if (a.startsWith('on')) el.addEventListener(a.slice(2), v);
      else el.setAttribute(a, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  };
  const isNum = v => typeof v === 'number' && !Number.isNaN(v);
  const fmtNum = v => {
    if (!isNum(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (a >= 100) return String(+v.toFixed(0));
    if (a >= 10) return String(+v.toFixed(1));
    return String(+v.toFixed(3));
  };
  const fmtP = p => {
    const pct = p * 100;
    if (pct < 0.1) return pct.toFixed(2) + '%';
    if (pct < 10) return pct.toFixed(1) + '%';
    return pct.toFixed(0) + '%';
  };
  const fmtTick = p => {
    const pct = p * 100;
    return (pct >= 1 ? String(+pct.toFixed(0)) : String(+pct.toFixed(pct < 0.1 ? 2 : 1))) + '%';
  };
  const fmtSigned = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);

  function displayValue(f) {
    const v = state[f];
    const fd = FIELD[f];
    if (!fd) return isNum(v) ? (v ? '투여' : '미투여') : '—';
    if (!isNum(v)) return '미측정';
    if (fd.type === 'num') return `${fmtNum(v)}${fd.unit ? ' ' + fd.unit : ''}`;
    const o = fd.opts.find(([ov]) => ov === v);
    return o ? `${o[1]}${fd.unit ? ' ' + fd.unit : ''}` : fmtNum(v);
  }

  /* ---------- form ---------- */
  function fieldRow(f) {
    const id = 'f_' + f.k.replace(/[^a-z0-9]/gi, '_');
    let ctl;
    if (f.type === 'num') {
      ctl = h('div', { class: 'numwrap' },
        h('input', { id, type: 'number', inputmode: 'decimal', step: f.step, placeholder: f.req ? '입력' : '미측정',
          oninput: e => { const v = e.target.value.trim(); set(f.k, v === '' ? NaN : parseFloat(v)); } }),
        f.unit ? h('span', { class: 'unit' }, f.unit) : null);
    } else if (f.type === 'sel') {
      ctl = h('select', { id, onchange: e => set(f.k, e.target.value === '' ? NaN : +e.target.value) },
        h('option', { value: '' }, f.na ? '미측정' : '선택'),
        f.opts.map(([v, t]) => h('option', { value: v }, t + (f.unit ? ` ${f.unit}` : ''))));
    } else {
      ctl = h('div', { class: 'seg', role: 'radiogroup', id, 'aria-label': f.label },
        f.opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'data-v': v === null ? '' : v,
          'aria-checked': 'false', onclick: () => set(f.k, v === null ? NaN : v) }, t)));
    }
    const s = st[f.k];
    const rangeTxt = f.type === 'num' && s && isNum(s.p01) ? `학습 1–99%: ${fmtNum(s.p01)}–${fmtNum(s.p99)}` : '';
    return h('div', { class: 'field', 'data-k': f.k },
      h('label', { for: id, class: 'flabel' },
        h('span', null, f.label),
        f.req ? h('span', { class: 'badge req' }, '필수') : f.rec ? h('span', { class: 'badge rec', title: '학습 데이터에서 거의 항상 측정된 검사입니다' }, '권장') : null),
      ctl,
      h('div', { class: 'fnote' }, f.hint ? h('span', null, f.hint) : null, rangeTxt ? h('span', { class: 'range' }, rangeTxt) : null),
      h('div', { class: 'fwarn', 'aria-live': 'polite' }));
  }

  function buildForm() {
    const root = $('#form');
    for (const g of GROUPS) {
      root.append(h('section', { class: 'card fcard', id: 'g_' + g.id },
        h('h2', null, g.title, g.lab ? h('small', null, '그날 미측정 → 가장 최근 값 · 입원 후 미측정 → 비움') : null),
        g.id === 'cr' ? h('div', { class: 'kdigo', id: 'kdigo' }) : null,
        h('div', { class: 'fgrid' }, g.fields.map(fieldRow))));
    }
    root.append(h('section', { class: 'card fcard', id: 'g_drug' },
      h('h2', null, '약물·수혈 ', h('small', null, '해당 일 투여 여부')),
      DRUGS.map(([t, ks]) => h('div', { class: 'dgroup' }, h('div', { class: 'dtitle' }, t),
        h('div', { class: 'chips' }, ks.map(k => h('button', { type: 'button', class: 'chip', 'data-k': k,
          'aria-pressed': 'false', onclick: () => set(k, state[k] ? 0 : 1) }, nm(k))))))));
  }

  function syncControls() {
    for (const f of ALLF) {
      const row = document.querySelector(`.field[data-k="${CSS.escape(f.k)}"]`);
      const v = state[f.k];
      if (f.type === 'num') {
        const inp = row.querySelector('input');
        if (document.activeElement !== inp) inp.value = isNum(v) ? String(v) : '';
      } else if (f.type === 'sel') {
        row.querySelector('select').value = isNum(v) ? String(v) : '';
      } else {
        row.querySelectorAll('button').forEach(b => {
          const bv = b.dataset.v === '' ? NaN : +b.dataset.v;
          const on = (Number.isNaN(bv) && !isNum(v)) || bv === v;
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      }
    }
    document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', state[c.dataset.k] ? 'true' : 'false'));
  }

  function fieldWarnings() {
    for (const f of ALLF) {
      const row = document.querySelector(`.field[data-k="${CSS.escape(f.k)}"]`);
      const w = row.querySelector('.fwarn');
      const v = state[f.k];
      let msg = '';
      if (f.type === 'num' && isNum(v)) {
        const s = st[f.k];
        if (f.lo !== undefined && (v < f.lo || v > f.hi)) msg = f.loMsg;
        else if (f.hiHard !== undefined && v >= f.hiHard) msg = f.hiMsg;
        else if (s && isNum(s.p01) && (v < s.p01 || v > s.p99)) msg = '학습 데이터 1–99% 범위 밖';
      } else if (!isNum(v) && f.rec) {
        msg = '학습 데이터에서 거의 항상 측정된 검사입니다. 비우면 예측이 불안정할 수 있습니다';
      }
      w.textContent = msg;
      row.classList.toggle('warn', !!msg);
      row.classList.toggle('missing', !!f.req && !isNum(v));
    }
    const b = state['base creatinine'], c = state.Creatinine, kd = $('#kdigo');
    if (isNum(b) && isNum(c) && b > 0) {
      const r = c / b, d = c - b;
      const aki = r >= 1.5 || d >= 0.3;
      kd.className = 'kdigo' + (aki ? ' on' : '');
      kd.textContent = aki
        ? `현재 creatinine이 이미 KDIGO AKI 기준입니다 (×${r.toFixed(2)}, ${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} mg/dL). 이 모델은 다음날의 AKI 상태를 예측합니다.`
        : `Baseline 대비 ×${r.toFixed(2)} · ${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} mg/dL (KDIGO 기준: ×1.5 또는 +0.3)`;
    } else { kd.className = 'kdigo'; kd.textContent = ''; }
  }

  let raf = 0;
  function set(k, v) { state[k] = v; schedule(); }
  function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); }
  function load(v) {
    for (const f of M.features) state[f] = isNum(v[f]) ? v[f] : DRUGK.has(f) ? 0 : NaN;
    update();
  }

  /* ---------- compute + render ---------- */
  const slotOf = new Map();
  function assignSlots(top) {
    for (const [f] of slotOf) if (!top.includes(f)) slotOf.delete(f);
    const used = new Set(slotOf.values());
    for (const f of top) {
      if (slotOf.has(f)) continue;
      let s = 0; while (used.has(s)) s++;
      slotOf.set(f, s); used.add(s);
    }
  }

  let last = null;
  function update() {
    syncControls();
    fieldWarnings();
    const miss = REQ.filter(k => !isNum(state[k]));
    if (miss.length) { renderEmpty(miss); return; }
    const x = M.features.map(f => DRUGK.has(f) && !isNum(state[f]) ? 0 : state[f]);
    const margin = E.margin(M, x);
    const p = E.sigmoid(margin);
    const { phi, bias } = E.shap(M, x);
    const order = phi.map((_, i) => i).sort((a, b) => Math.abs(phi[b]) - Math.abs(phi[a]));
    const top = order.slice(0, K).filter(i => Math.abs(phi[i]) > 1e-4).map(i => M.features[i]);
    assignSlots(top);
    last = { p, margin, phi, bias, order, top };
    document.body.classList.remove('empty');
    renderHero(last); renderChart(last); renderLegend(last); renderTable(last);
  }

  function renderEmpty(miss) {
    document.body.classList.add('empty');
    last = null;
    $('#hero-main').innerHTML = '';
    $('#hero-main').append(h('div', { class: 'hero-label' }, '24시간 내 AKI 발생 확률'),
      h('div', { class: 'hero-num muted' }, '—'),
      h('p', { class: 'emptymsg' }, '필수 항목을 입력하면 바로 계산됩니다: ', miss.map(k => FIELD[k].label).join(', ')));
    $('#chart').innerHTML = ''; $('#legend').innerHTML = ''; $('#ftable').innerHTML = '';
    $('#mbar-p').textContent = '—'; $('#mbar-d').textContent = '필수 항목 입력 필요';
  }

  function percentileTop(p) {
    const q = M.meta.valid_prob_quantiles;
    let i = 0; while (i < q.length - 1 && q[i + 1] <= p) i++;
    let frac = i / (q.length - 1);
    if (p >= q[q.length - 1]) frac = 1;
    return 1 - frac;
  }

  function renderHero(r) {
    const pos = r.p > CUT;
    const top = percentileTop(r.p);
    const topTxt = top <= 0.005 ? '상위 0.5% 이내' : `상위 ${top < 0.1 ? (top * 100).toFixed(1) : Math.round(top * 100)}%`;
    const oddsX = Math.exp(r.margin - r.bias);
    const hero = $('#hero-main');
    hero.innerHTML = '';
    hero.append(
      h('div', { class: 'hero-label' }, '24시간 내 AKI 발생 확률 ', h('span', null, 'KDIGO stage 1–3')),
      h('div', { class: 'hero-row' },
        h('div', { class: 'hero-num' }, fmtP(r.p)),
        h('div', { class: 'pill ' + (pos ? 'crit' : 'good'), role: 'status' },
          h('span', { class: 'ico', 'aria-hidden': 'true' }, pos ? '▲' : '●'),
          pos ? `양성 · 기준 ${fmtP(CUT)} 초과` : `음성 · 기준 ${fmtP(CUT)} 이하`)),
      h('dl', { class: 'ctx' },
        h('div', null, h('dt', null, '검증 세트 환자-일 대비'), h('dd', null, topTxt)),
        h('div', null, h('dt', null, '평균 일별 AKI 발생 확률 ' + fmtP(E.sigmoid(r.bias)) + ' 대비 odds'), h('dd', null, '×' + (oddsX >= 10 ? oddsX.toFixed(0) : oddsX.toFixed(1))))));
    $('#mbar-p').textContent = fmtP(r.p);
    $('#mbar-d').textContent = pos ? '양성 판정' : '음성 판정';
    $('#mbar').classList.toggle('pos', pos);
  }

  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, text) => {
    const el = document.createElementNS(SVGNS, tag);
    for (const [a, v] of Object.entries(attrs || {})) el.setAttribute(a, v);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function roundedPath(x, y0, y1, w, rTop, rBot) {
    const top = Math.min(y0, y1), bot = Math.max(y0, y1), hh = bot - top;
    rTop = Math.min(rTop, hh / 2, w / 2); rBot = Math.min(rBot, hh / 2, w / 2);
    return `M${x},${top + rTop}a${rTop},${rTop} 0 0 1 ${rTop},${-rTop}h${w - 2 * rTop}a${rTop},${rTop} 0 0 1 ${rTop},${rTop}` +
      `V${bot - rBot}a${rBot},${rBot} 0 0 1 ${-rBot},${rBot}h${-(w - 2 * rBot)}a${rBot},${rBot} 0 0 1 ${-rBot},${-rBot}Z`;
  }

  function renderChart(r) {
    const box = $('#chart');
    const W = Math.max(200, Math.min(box.clientWidth || 300, 360)), H = 380;
    const L = 44, T = 14, B = 14;
    const barX = L + 16, barW = 46, lineEnd = barX + barW + 16, labX = lineEnd + 6;
    const segs = [];
    let pb = 0, nb = 0;
    for (const f of r.top) {
      const v = r.phi[FI[f]];
      if (v >= 0) { segs.push({ f, v, y0: pb, y1: pb + v }); pb += v; }
      else { segs.push({ f, v, y0: nb, y1: nb + v }); nb += v; }
    }
    let oPos = 0, oNeg = 0, nPos = 0, nNeg = 0;
    for (let j = 0; j < r.phi.length; j++) {
      if (r.top.includes(M.features[j])) continue;
      const v = r.phi[j];
      if (v > 0) { oPos += v; nPos++; } else if (v < 0) { oNeg += v; nNeg++; }
    }
    if (oPos > 1e-4) { segs.push({ other: true, v: oPos, n: nPos, y0: pb, y1: pb + oPos }); pb += oPos; }
    if (oNeg < -1e-4) { segs.push({ other: true, v: oNeg, n: nNeg, y0: nb, y1: nb + oNeg }); nb += oNeg; }
    const net = r.phi.reduce((a, b) => a + b, 0);
    const yc = E.logit(CUT) - r.bias;
    let lo = Math.min(nb, net, yc, 0), hi = Math.max(pb, net, yc, 0);
    const span0 = hi - lo;
    if (span0 < 3) { const pad = (3 - span0) / 2; lo -= pad; hi += pad; }
    const pad = (hi - lo) * 0.05; lo -= pad; hi += pad;
    const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);

    const svg = sv('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img',
      'aria-label': `예측 확률 ${fmtP(r.p)}. 기여도 순: ` + r.top.map(f => `${nm(f)} ${fmtSigned(r.phi[FI[f]])}`).join(', ') });

    const ticks = [];
    const p0 = E.sigmoid(r.bias);
    const cand = [0.0001, 0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 0.5, 0.7, 0.9, 0.97, 0.99, 0.999];
    const taken = [Y(0), Y(yc)];
    for (const p of cand) {
      const yv = E.logit(p) - r.bias;
      if (yv < lo || yv > hi) continue;
      const py = Y(yv);
      if (taken.some(t => Math.abs(t - py) < 17)) continue;
      taken.push(py); ticks.push([p, py]);
    }
    const g = sv('g', { class: 'axis' });
    for (const [p, py] of ticks) {
      g.append(sv('line', { x1: L, x2: lineEnd, y1: py, y2: py, class: 'grid' }));
      g.append(sv('text', { x: L - 8, y: py, class: 'tick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, fmtTick(p)));
    }
    g.append(sv('line', { x1: L, x2: L, y1: T, y2: H - B, class: 'spine' }));
    svg.append(g);

    const sg = sv('g', { class: 'segs' });
    const posSegs = segs.filter(s => s.v >= 0), negSegs = segs.filter(s => s.v < 0);
    const outerPos = posSegs[posSegs.length - 1], outerNeg = negSegs[negSegs.length - 1];
    for (const s of segs) {
      let ya = Y(s.y0), yb = Y(s.y1);
      const up = s.v >= 0;
      if (up) { ya -= 1; yb += 1; } else { ya += 1; yb -= 1; }
      if ((up && ya - yb < 1) || (!up && yb - ya < 1)) { if (up) yb = ya - 1; else yb = ya + 1; }
      const outer = s === outerPos || s === outerNeg;
      const d = up ? roundedPath(barX, yb, ya, barW, outer ? 4 : 0, 0) : roundedPath(barX, ya, yb, barW, 0, outer ? 4 : 0);
      const cls = s.other ? 'bseg other' : `bseg s${slotOf.get(s.f)}`;
      const el = sv('path', { d, class: cls, 'data-f': s.other ? (up ? '__op' : '__on') : s.f, tabindex: '0' });
      el.addEventListener('pointerenter', ev => showTip(ev, s));
      el.addEventListener('pointermove', ev => moveTip(ev));
      el.addEventListener('pointerleave', hideTip);
      el.addEventListener('focus', ev => showTip(ev, s, true));
      el.addEventListener('blur', hideTip);
      sg.append(el);
    }
    svg.append(sg);

    svg.append(sv('line', { x1: L, x2: lineEnd, y1: Y(0), y2: Y(0), class: 'baseline' }));
    svg.append(sv('line', { x1: L, x2: lineEnd, y1: Y(yc), y2: Y(yc), class: 'cutline' }));

    const cx = barX + barW / 2, cy = Y(net);
    svg.append(sv('circle', { cx, cy, r: 7, class: 'dotring' }));
    svg.append(sv('circle', { cx, cy, r: 5.5, class: 'dot' }));

    const LH = 14;
    const labels = [
      { y: cy, lines: [`예측 ${fmtP(r.p)}`], cls: 'lab strong', from: [cx + 7, cy] },
      { y: Y(yc), lines: [`판정 기준 ${fmtP(CUT)}`], cls: 'lab cut', from: [lineEnd, Y(yc)] },
      { y: Y(0), lines: ['평균 일별 AKI', `발생 확률 ${fmtP(p0)}`], cls: 'lab', from: [lineEnd, Y(0)] },
    ].sort((a, b) => a.y - b.y);
    for (const l of labels) l.hh = l.lines.length * LH;
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let i = 1; i < labels.length; i++) {
        const need = (labels[i].hh + labels[i - 1].hh) / 2 + 3, d = labels[i].y - labels[i - 1].y;
        if (d < need) { const s = (need - d) / 2; labels[i - 1].y -= s; labels[i].y += s; moved = true; }
      }
      for (const l of labels) l.y = Math.min(H - B - l.hh / 2, Math.max(T + l.hh / 2, l.y));
      if (!moved) break;
    }
    for (const l of labels) {
      const [fx, fy] = l.from;
      if (Math.abs(fy - l.y) > 1 || fx < lineEnd) svg.append(sv('path', { d: `M${fx},${fy}L${labX - 3},${l.y}`, class: 'leader' }));
      const t = sv('text', { x: labX, y: l.y - (l.lines.length - 1) * LH / 2, class: l.cls, 'dominant-baseline': 'middle' });
      l.lines.forEach((ln, i) => t.append(sv('tspan', { x: labX, dy: i ? LH : 0 }, ln)));
      svg.append(t);
    }
    box.innerHTML = '';
    box.append(svg);
  }

  const tip = () => $('#tip');
  function tipHtml(s) {
    if (s.other) {
      return `<b>Other features</b><br>${s.n}개 변수 합산 · ${s.v >= 0 ? '위험 ↑' : '위험 ↓'}<br>` +
        `<span class="tnum">${fmtSigned(s.v)}</span> log-odds · odds ×${Math.exp(s.v).toFixed(2)}`;
    }
    return `<b>${nm(s.f)}</b><br>입력값 ${displayValue(s.f)}<br>` +
      `<span class="tnum">${fmtSigned(s.v)}</span> log-odds · odds ×${Math.exp(s.v).toFixed(2)}`;
  }
  function showTip(ev, s, focus) {
    const t = tip(); t.innerHTML = tipHtml(s); t.hidden = false;
    highlight(s.other ? null : s.f, true);
    if (focus) { const r = ev.target.getBoundingClientRect(); place(r.right + 8, r.top + r.height / 2); } else moveTip(ev);
  }
  function moveTip(ev) { place(ev.clientX + 14, ev.clientY + 10); }
  function place(x, y) {
    const t = tip(); const w = t.offsetWidth, hh = t.offsetHeight;
    t.style.left = Math.min(x, window.innerWidth - w - 8) + 'px';
    t.style.top = Math.min(y, window.innerHeight - hh - 8) + 'px';
  }
  function hideTip() { tip().hidden = true; highlight(null, false); }
  function highlight(f, on) {
    document.querySelectorAll('#chart .bseg').forEach(el => el.classList.toggle('dim', on && !!f && el.dataset.f !== f));
    document.querySelectorAll('#legend li').forEach(el => el.classList.toggle('hl', on && el.dataset.f === f));
  }

  function renderLegend(r) {
    const ul = $('#legend'); ul.innerHTML = '';
    for (const f of r.top) {
      const v = r.phi[FI[f]];
      const li = h('li', { 'data-f': f, tabindex: '0' },
        h('span', { class: `sw s${slotOf.get(f)}`, 'aria-hidden': 'true' }),
        h('span', { class: 'lname' }, nm(f), h('small', null, displayValue(f))),
        h('span', { class: 'lval tnum' }, fmtSigned(v)));
      li.addEventListener('pointerenter', () => highlight(f, true));
      li.addEventListener('pointerleave', () => highlight(null, false));
      li.addEventListener('focus', () => highlight(f, true));
      li.addEventListener('blur', () => highlight(null, false));
      ul.append(li);
    }
    const rest = r.phi.length - r.top.length;
    const oSum = r.phi.reduce((a, b) => a + b, 0) - r.top.reduce((a, f) => a + r.phi[FI[f]], 0);
    ul.append(h('li', { class: 'other' }, h('span', { class: 'sw other', 'aria-hidden': 'true' }),
      h('span', { class: 'lname' }, 'Other features', h('small', null, `나머지 ${rest}개 합`)),
      h('span', { class: 'lval tnum' }, fmtSigned(oSum))));
  }

  let showAll = false;
  function renderTable(r) {
    const box = $('#ftable'); box.innerHTML = '';
    const rows = r.order.filter(i => Math.abs(r.phi[i]) > 0);
    const zero = r.phi.length - rows.length;
    const shown = showAll ? rows : rows.slice(0, 12);
    const maxA = Math.max(...rows.map(i => Math.abs(r.phi[i])), 1e-9);
    const tbl = h('table', null,
      h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, '변수'), h('th', null, '입력값'),
        h('th', { class: 'cbar' }, h('div', { class: 'cbh' }, h('span', null, '↓낮춤'), h('span', null, '높임↑'))), h('th', { class: 'num' }, 'log-odds'))),
      h('tbody', null, shown.map((i, n) => {
        const f = M.features[i], v = r.phi[i], wpc = Math.abs(v) / maxA * 50;
        const slot = slotOf.has(f) ? slotOf.get(f) : null;
        return h('tr', null,
          h('td', { class: 'rank tnum' }, String(n + 1)),
          h('td', { class: 'vname' }, slot !== null ? h('span', { class: `sw s${slot}`, 'aria-hidden': 'true' }) : h('span', { class: 'sw none', 'aria-hidden': 'true' }), nm(f)),
          h('td', { class: 'vval' }, displayValue(f)),
          h('td', { class: 'cbar' }, h('div', { class: 'track' },
            h('div', { class: 'mid' }),
            h('div', { class: 'fill ' + (v >= 0 ? 'up' : 'down'), style: v >= 0 ? `left:50%;width:${wpc}%` : `right:50%;width:${wpc}%` }))),
          h('td', { class: 'num tnum' }, fmtSigned(v)));
      })));
    box.append(tbl);
    const ctl = h('div', { class: 'tfoot' });
    if (rows.length > 12) ctl.append(h('button', { type: 'button', class: 'linkbtn', onclick: () => { showAll = !showAll; renderTable(last); } },
      showAll ? '상위 12개만 보기' : `전체 ${rows.length}개 보기`));
    if (zero) ctl.append(h('span', { class: 'muted' }, ` 기여도 0인 변수 ${zero}개 생략`));
    box.append(ctl);
  }

  /* ---------- chrome ---------- */
  function initTheme() {
    const btn = $('#theme');
    let saved = null;
    try { saved = localStorage.getItem('aki-theme'); } catch (e) { /* storage unavailable */ }
    if (saved) document.documentElement.dataset.theme = saved;
    btn.addEventListener('click', () => {
      const cur = document.documentElement.dataset.theme ||
        (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('aki-theme', next); } catch (e) { /* storage unavailable */ }
    });
  }

  function initExamples() {
    const sel = $('#example');
    for (const [k, ex] of Object.entries(EXAMPLES)) sel.append(h('option', { value: k }, ex.label));
    sel.append(h('option', { value: 'clear' }, '모두 비우기'));
    sel.addEventListener('change', () => {
      const k = sel.value;
      if (k === 'clear') load({}); else load(EXAMPLES[k].v);
    });
  }

  const pct1 = v => (v * 100).toFixed(1) + '%';
  function initMeta() {
    const m = M.meta;
    $('#m-auc').textContent = m.auroc_valid.toFixed(3);
    $('#m-rate').textContent = `${pct1(DR.valid_events / DR.valid_days)}`;
    $('#m-rows').textContent = m.n_valid_rows.toLocaleString('en-US');
    $('#r-train').textContent = `${pct1(DR.train_events / DR.train_days)} (${DR.train_events.toLocaleString('en-US')}/${DR.train_days.toLocaleString('en-US')})`;
    $('#r-valid').textContent = `${pct1(DR.valid_events / DR.valid_days)} (${DR.valid_events}/${DR.valid_days.toLocaleString('en-US')})`;
  }

  function showOp() {
    $('#cutperf').textContent = `검증 세트 특이도 ${pct1(OP.specificity)} · 민감도 ${pct1(OP.sensitivity)}`;
    $('#m-cut').textContent = fmtP(CUT);
    $('#m-spec').textContent = pct1(OP.specificity);
    $('#m-sens').textContent = pct1(OP.sensitivity);
  }

  function initCut() {
    const sel = $('#cutsel');
    for (const o of OPS) sel.append(h('option', { value: o.key }, `${fmtP(o.threshold)} · ${o.label}`));
    let saved = null;
    try { saved = localStorage.getItem('aki-cut'); } catch (e) { /* storage unavailable */ }
    const pick = k => { OP = OPS.find(o => o.key === k) || OPS[0]; CUT = OP.threshold; sel.value = OP.key; showOp(); };
    pick(saved);
    sel.addEventListener('change', () => {
      pick(sel.value);
      try { localStorage.setItem('aki-cut', OP.key); } catch (e) { /* storage unavailable */ }
      update();
    });
  }

  function initMobileBar() {
    const res = $('#result'), bar = $('#mbar');
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(es => { bar.classList.toggle('show', !es[0].isIntersecting); }, { threshold: 0.05 }).observe(res);
    bar.addEventListener('click', () => res.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  buildForm(); initTheme(); initExamples(); initMeta(); initCut(); initMobileBar();
  let rw = 0;
  window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => last && renderChart(last), 120); });
  $('#example').value = 'typical';
  load(EXAMPLES.typical.v);
  window.AKIApp = { state, load, set, get last() { return last; }, get cut() { return CUT; } };
})();
