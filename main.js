// ============================================================
//  Strategic Session 2027 Workbook — Obsidian Plugin
//  Рендерит все 21 страницу рабочей тетради из блоков ```swb-...```
//  и сохраняет клики по процентам/чекбоксам прямо в исходный код.
// ============================================================
const { Plugin, TFile } = require('obsidian');

const SWB_MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const SWB_MONTHS_SHORT = ['Янв', 'Фев', 'Март', 'Апр', 'Май', 'Июнь', 'Июль', 'Авг', 'Сент', 'Окт', 'Ноябрь', 'Дек'];

function parseKv(source) {
  const out = {};
  for (const raw of String(source || '').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    out[k] = v;
  }
  return out;
}

function splitImageAndText(val) {
  const s = String(val || '').trim();
  const m = s.match(/^(!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\))\s*(?:\|\s*)?(.*)$/);
  if (m) return { img: m[1].trim(), text: (m[2] || '').trim() };
  const parts = s.split('|');
  if (parts.length > 1) return { img: parts[0].trim(), text: parts.slice(1).join('|').trim() };
  return { img: '', text: s };
}

function resolveImgSrc(app, sourcePath, rawImg) {
  if (!rawImg) return null;
  let link = rawImg.trim();
  const wiki = link.match(/^!\[\[([^|\]]+)(?:\|[^\]]*)?\]\]$/);
  if (wiki) link = wiki[1].trim();
  else {
    const md = link.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
    if (md) link = md[1].trim();
  }
  if (/^https?:\/\//i.test(link) || /^data:/i.test(link)) return link;
  const file = app.metadataCache.getFirstLinkpathDest(link, sourcePath || '');
  if (file instanceof TFile) return app.vault.getResourcePath(file);
  return null;
}

function createSheet(el, title, subtitle, modClass = '') {
  el.empty();
  const sheet = el.createDiv({ cls: 'swb-sheet ' + modClass });
  sheet.createDiv({ cls: 'swb-frame-outer' });
  sheet.createDiv({ cls: 'swb-frame-inner' });
  sheet.createDiv({ cls: 'swb-decor-top-left' });
  sheet.createDiv({ cls: 'swb-decor-bottom-right' });

  const body = sheet.createDiv({ cls: 'swb-body' });
  if (title) {
    const head = body.createDiv({ cls: 'swb-head' });
    head.createDiv({ cls: 'swb-star-divider' });
    head.createEl('h2', { cls: 'swb-title', text: title });
    if (subtitle) head.createDiv({ cls: 'swb-sub', text: subtitle });
  }
  return body;
}

function renderLines(parent, text, minLines = 3) {
  const wrap = parent.createDiv({ cls: 'swb-lines' });
  const rawLines = String(text || '').split(/\\n|\n/).map((s) => s.trim()).filter(Boolean);
  const count = Math.max(minLines, rawLines.length);
  for (let i = 0; i < count; i++) {
    wrap.createDiv({ cls: 'swb-line', text: rawLines[i] || '' });
  }
}

async function updateBlockLine(app, ctx, el, lineMatcher, replacer) {
  const info = ctx.getSectionInfo(el);
  if (!info || !ctx.sourcePath) return;
  const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
  if (!(file instanceof TFile)) return;
  await app.vault.process(file, (content) => {
    const lines = content.split('\n');
    for (let i = info.lineStart + 1; i < info.lineEnd && i < lines.length; i++) {
      if (lineMatcher(lines[i])) {
        lines[i] = replacer(lines[i]);
        break;
      }
    }
    return lines.join('\n');
  });
}

module.exports = class StrategicWorkbookPlugin extends Plugin {
  async onload() {
    // 1. Обложка (Страница 1)
    this.registerMarkdownCodeBlockProcessor('swb-cover', (src, el, ctx) => {
      const data = parseKv(src);
      el.empty();
      const cover = el.createDiv({ cls: 'swb-cover' });
      const bgUrl = resolveImgSrc(this.app, ctx.sourcePath, data['Фон']);
      if (bgUrl) cover.style.backgroundImage = `url("${bgUrl}")`;
      cover.createDiv({ cls: 'swb-cover-overlay' });
      const inner = cover.createDiv({ cls: 'swb-cover-inner' });
    });

    // 2. Карта года — единая змейка из 12 месяцев (Страница 2)
    this.registerMarkdownCodeBlockProcessor('swb-year-map', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        data['Заголовок'] || 'Карта года',
        data['Подзаголовок'] || 'Заполните ваш таймлайн года — выберите одну самую говорящую фотографию и напишите, о чем был этот месяц',
        'swb-page-map'
      );

      const grid = body.createDiv({ cls: 'swb-map-grid' });

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('swb-snake-svg');
      grid.appendChild(svg);

      const maskId = 'swb-snake-mask-' + Math.random().toString(36).slice(2, 9);

      const rows = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [8, 9],
        [10, 11],
      ];

      const circles = [];
      const textBoxes = [];

      rows.forEach((pair, rIdx) => {
        const rowEl = grid.createDiv({ cls: 'swb-map-row ' + (rIdx % 2 === 1 ? 'is-reverse' : '') });
        if (rIdx === 1 || rIdx === 3) {
          rowEl.createDiv({ cls: 'swb-map-trees' });
        }

        pair.forEach((mIdx, pos) => {
          const mName = SWB_MONTHS[mIdx];
          const { img, text } = splitImageAndText(data[mName]);
          const node = rowEl.createDiv({ cls: 'swb-map-node ' + (pos === 0 ? 'is-left' : 'is-right') });

          const textBox = node.createDiv({ cls: 'swb-map-text' });
          textBox.createDiv({ cls: 'swb-map-mname', text: mName });
          renderLines(textBox, text, 3);
          textBoxes[mIdx] = textBox;

          const circle = node.createDiv({ cls: 'swb-circle-photo' });
          circles[mIdx] = circle;

          const url = resolveImgSrc(this.app, ctx.sourcePath, img);
          if (url) {
            const im = circle.createEl('img', { attr: { src: url, alt: mName } });
            im.addClass('swb-photo-img');
          } else {
            circle.createSpan({ cls: 'swb-photo-hint', text: '📷' });
          }
        });
      });

      const drawSnake = () => {
        const gRect = grid.getBoundingClientRect();
        if (!gRect.width || !gRect.height) return;

        if (gRect.width < 520) {
          svg.innerHTML = '';
          return;
        }

        svg.setAttribute('viewBox', `0 0 ${gRect.width} ${gRect.height}`);

        const pts = circles.map((c) => {
          const r = c.getBoundingClientRect();
          return {
            x: r.left - gRect.left + r.width / 2,
            y: r.top - gRect.top + r.height / 2,
          };
        });

        if (pts.length < 12) return;

        let d = `M ${pts[0].x} ${pts[0].y}`;

        for (let i = 0; i < pts.length - 1; i++) {
          const p1 = pts[i];
          const p2 = pts[i + 1];

          if (i % 2 === 0) {
            d += ` L ${p2.x} ${p2.y}`;
          } else {
            const rowIndex = Math.floor(i / 2);
            const isRightTurn = rowIndex % 2 === 0;
            const buldge = isRightTurn ? 95 : -95;

            const cp1x = p1.x + buldge;
            const cp1y = p1.y;
            const cp2x = p2.x + buldge;
            const cp2y = p2.y;

            d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
          }
        }

        const padX = 8;
        const padY = 6;
        const cutouts = textBoxes.map((tb) => {
          if (!tb) return '';
          const r = tb.getBoundingClientRect();
          if (!r.width || !r.height) return '';
          const x = r.left - gRect.left - padX;
          const y = r.top - gRect.top - padY;
          const w = r.width + padX * 2;
          const h = r.height + padY * 2;
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="8" fill="black" />`;
        }).join('');

        svg.innerHTML = `
          <defs>
            <mask id="${maskId}" maskUnits="userSpaceOnUse" x="-150" y="-50" width="${gRect.width + 300}" height="${gRect.height + 100}">
              <rect x="-150" y="-50" width="${gRect.width + 300}" height="${gRect.height + 100}" fill="white" />
              ${cutouts}
            </mask>
          </defs>
          <g mask="url(#${maskId})">
            <path d="${d}" class="swb-snake-shadow" />
            <path d="${d}" class="swb-snake-base" />
            <path d="${d}" class="swb-snake-stripes" />
          </g>
        `;
      };

      requestAnimationFrame(() => {
        drawSnake();
        setTimeout(drawSnake, 150);
      });
      const ro = new ResizeObserver(() => drawSnake());
      ro.observe(grid);
    });

    // 3. Топ событий и достижений года (Страница 3)
    this.registerMarkdownCodeBlockProcessor('swb-top-events', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        data['Заголовок'] || 'Топ событий года',
        data['Подзаголовок'] || 'Составьте на этой странице свой рейтинг лучших событий и главных достижений года, дополните их фотографиями',
        'swb-page-events'
      );

      body.createDiv({ cls: 'swb-sec-label', text: 'Топ-5 событий года' });
      const evGrid = body.createDiv({ cls: 'swb-events-grid' });
      for (let i = 1; i <= 5; i++) {
        const { img, text } = splitImageAndText(data[`Событие ${i}`]);
        const card = evGrid.createDiv({ cls: `swb-event-card is-pos-${i}` });
        const circle = card.createDiv({ cls: 'swb-event-circle' });
        const url = resolveImgSrc(this.app, ctx.sourcePath, img);
        if (url) {
          circle.createEl('img', { cls: 'swb-photo-img', attr: { src: url, alt: `Событие ${i}` } });
        } else {
          circle.createSpan({ cls: 'swb-event-num', text: String(i) });
        }
        renderLines(card, text, 3);
      }

      body.createDiv({ cls: 'swb-sec-label', text: '🏆 Топ-5 достижений года' });
      const achGrid = body.createDiv({ cls: 'swb-ach-grid' });
      for (let i = 1; i <= 5; i++) {
        const { img, text } = splitImageAndText(data[`Достижение ${i}`]);
        const box = achGrid.createDiv({ cls: `swb-ach-card is-pos-${i}` });
        box.createSpan({ cls: 'swb-ach-num', text: String(i) });
        const url = resolveImgSrc(this.app, ctx.sourcePath, img);
        if (url) {
          box.createEl('img', { cls: 'swb-ach-img', attr: { src: url, alt: `Достижение ${i}` } });
        }
        if (text) box.createDiv({ cls: 'swb-ach-text', text });
      }
    });

    // 4. Общие итоги года / Место для подумать (Страницы 4 и 9)
    this.registerMarkdownCodeBlockProcessor('swb-lined-page', (src, el) => {
      const lines = String(src || '').split('\n');
      let title = 'Общие итоги года';
      let subtitle = '';
      let rowsCount = 24;
      const items = [];

      for (const raw of lines) {
        const l = raw.trim();
        if (l.startsWith('Заголовок:')) title = l.slice(10).trim();
        else if (l.startsWith('Подзаголовок:')) subtitle = l.slice(13).trim();
        else if (l.startsWith('Строк:')) rowsCount = parseInt(l.slice(6).trim(), 10) || 24;
        else if (l.startsWith('- ')) items.push(l.slice(2).trim());
        else if (l && !l.startsWith('//')) items.push(l);
      }

      const body = createSheet(el, title, subtitle, 'swb-page-lined');
      const sheetLines = body.createDiv({ cls: 'swb-full-lines' });
      const total = Math.max(rowsCount, items.length);
      for (let i = 0; i < total; i++) {
        sheetLines.createDiv({ cls: 'swb-line', text: items[i] || '' });
      }
    });

    // 5. Ритмы года — график с поддержкой сравнения с прошлым годом (Страница 5)
    this.registerMarkdownCodeBlockProcessor('swb-rhythms', (src, el) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        data['Заголовок'] || 'Ритмы года',
        data['Подзаголовок'] || 'Я предлагаю вам проанализировать ваши спады и подъемы года. Отметьте на графике ваш уровень ресурса и продуктивности от -5 совсем плохо до +5 великолепно',
        'swb-page-rhythms'
      );

      const s1Name = data['Серия 1'] || 'Уровень ресурса';
      const s2Name = data['Серия 2'] || 'Продуктивность';
      const curYearLabel = data['Текущий год'] || data['Год'] || 'Этот год';
      const prevYearLabel = data['Прошлый год'] || 'Прошлый год';

      const parseSeries = (raw) => {
        if (!raw) return Array(12).fill(null);
        return raw.split(/[,;\s]+/).slice(0, 12).map((v) => {
          const t = v.trim();
          if (!t || t === '-' || t === 'null') return null;
          const n = parseFloat(t);
          return Number.isFinite(n) ? Math.max(-5, Math.min(5, n)) : null;
        });
      };

      const s1 = parseSeries(data['Ресурс'] || data['Значения 1']);
      const s2 = parseSeries(data['Продуктивность'] || data['Значения 2']);
      const prevS1 = parseSeries(data['Ресурс прошлый год'] || data['Прошлый ресурс']);
      const prevS2 = parseSeries(data['Продуктивность прошлый год'] || data['Прошлая продуктивность']);

      const hasPrev = prevS1.some((v) => v !== null) || prevS2.some((v) => v !== null);

      const legend = body.createDiv({ cls: 'swb-rhythm-legend' });
      const l1 = legend.createDiv({ cls: 'swb-rhythm-leg-item' });
      l1.createSpan({ cls: 'swb-leg-dot is-s1' });
      l1.createSpan({ text: s1Name });

      const l2 = legend.createDiv({ cls: 'swb-rhythm-leg-item' });
      l2.createSpan({ cls: 'swb-leg-dot is-s2' });
      l2.createSpan({ text: s2Name });

      if (hasPrev) {
        const yCur = legend.createDiv({ cls: 'swb-rhythm-leg-item is-year-tag' });
        const curPair = yCur.createSpan({ cls: 'swb-leg-pair' });
        curPair.createSpan({ cls: 'swb-leg-line is-s1 is-cur' });
        curPair.createSpan({ cls: 'swb-leg-line is-s2 is-cur' });
        yCur.createSpan({ text: curYearLabel });

        const yPrev = legend.createDiv({ cls: 'swb-rhythm-leg-item is-year-tag' });
        const prevPair = yPrev.createSpan({ cls: 'swb-leg-pair' });
        prevPair.createSpan({ cls: 'swb-leg-line is-s1 is-prev' });
        prevPair.createSpan({ cls: 'swb-leg-line is-s2 is-prev' });
        yPrev.createSpan({ text: prevYearLabel });
      }

      const chartBox = body.createDiv({ cls: 'swb-rhythm-chart' });
      const W = 680, H = 310, L = 34, R = 14, T = 18, B = 32;
      const plotW = W - L - R;
      const plotH = H - T - B;
      const colW = plotW / 12;
      const rowH = plotH / 11;

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('swb-rhythm-svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      chartBox.appendChild(svg);

      const yForVal = (val) => T + ((5 - val) + 0.5) * rowH;
      const xForCol = (idx) => L + (idx + 0.5) * colW;

      let svgHtml = '';

      for (let i = 0; i <= 11; i++) {
        const y = T + i * rowH;
        const isZeroLine = i === 5 || i === 6;
        svgHtml += `<line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="swb-grid-line${isZeroLine ? ' is-zero' : ''}" />`;
        if (i < 11) {
          const val = 5 - i;
          svgHtml += `<text x="${L - 8}" y="${(T + (i + 0.5) * rowH + 3.5).toFixed(1)}" text-anchor="end" class="swb-axis-label">${val}</text>`;
        }
      }

      svgHtml += `<line x1="${L}" x2="${L}" y1="${H - B}" y2="6" class="swb-axis-arrow" />`;
      svgHtml += `<polygon points="${L},2 ${L - 4},10 ${L + 4},10" class="swb-axis-arrow-head" />`;
      svgHtml += `<rect x="${L}" y="${H - B}" width="${plotW.toFixed(1)}" height="24" class="swb-months-bar" />`;

      for (let c = 0; c <= 12; c++) {
        const x = L + c * colW;
        svgHtml += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${H - B + 24}" class="swb-grid-line" />`;
        if (c < 12) {
          svgHtml += `<text x="${(x + colW / 2).toFixed(1)}" y="${H - B + 16}" text-anchor="middle" class="swb-month-label">${SWB_MONTHS_SHORT[c]}</text>`;
        }
      }

      const buildSeriesSvg = (vals, clsName, yearPrefix = '', dotRadius = 4.2) => {
        const pts = [];
        vals.forEach((v, i) => {
          if (v !== null && v !== undefined) pts.push({ i, v, x: xForCol(i), y: yForVal(v) });
        });
        if (!pts.length) return '';
        let out = '';
        if (pts.length > 1) {
          const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          out += `<path d="${d}" class="swb-series-line ${clsName}" />`;
        }
        for (const p of pts) {
          const prefix = yearPrefix ? `${yearPrefix} — ` : '';
          const label = `${prefix}${SWB_MONTHS[p.i]}: ${p.v > 0 ? '+' + p.v : p.v}`;
          out += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${dotRadius}" class="swb-series-dot ${clsName}"><title>${label}</title></circle>`;
        }
        return out;
      };

      svgHtml += buildSeriesSvg(prevS1, 'is-s1 is-prev', prevYearLabel, 3.0);
      svgHtml += buildSeriesSvg(prevS2, 'is-s2 is-prev', prevYearLabel, 3.0);

      svgHtml += buildSeriesSvg(s1, 'is-s1 is-cur', hasPrev ? curYearLabel : '', 4.2);
      svgHtml += buildSeriesSvg(s2, 'is-s2 is-cur', hasPrev ? curYearLabel : '', 4.2);

      svg.innerHTML = svgHtml;

      const questions = [
        ['Что было причиной моих подъемов? Как я могу на них влиять?', data['Причины подъемов']],
        ['Что было причиной моих спадов? Как я могу их избежать в следующем году?', data['Причины спадов']],
        ['Выводы и открытия:', data['Выводы']],
      ];
      for (const [qTitle, qAns] of questions) {
        const qBox = body.createDiv({ cls: 'swb-q-block' });
        qBox.createDiv({ cls: 'swb-q-title', text: qTitle });
        renderLines(qBox, qAns, 3);
      }
    });

        // 6. Подарки года (Страница 6) — только заполненные пункты
    this.registerMarkdownCodeBlockProcessor('swb-gifts', (src, el) => {
      const lines = String(src || '').split('\n');
      const big = [];
      const small = [];
      let mode = '';
      for (const raw of lines) {
        const l = raw.trim();
        if (!l || l.startsWith('//')) continue;
        if (/^Крупные подарки/i.test(l)) { mode = 'big'; continue; }
        if (/^Маленькие радости/i.test(l)) { mode = 'small'; continue; }
        const clean = l.replace(/^[-*]\s*/, '').trim();
        if (!clean) continue;
        if (mode === 'big') big.push(clean);
        else if (mode === 'small') small.push(clean);
      }

      const body = createSheet(
        el,
        'Подарки года',
        'Давайте соберем на этой странице все приятные неожиданности и подарки, которые вам преподнесла жизнь в этом году. Ключевое: это происходило без ваших усилий',
        'swb-page-gifts'
      );

      if (big.length > 0) {
        body.createDiv({ cls: 'swb-sec-label', text: 'Крупные подарки' });
        const bigGrid = body.createDiv({ cls: 'swb-gifts-grid' });
        for (const item of big) {
          const card = bigGrid.createDiv({ cls: 'swb-gift-card' });
          card.createSpan({ cls: 'swb-gift-ico', text: '🎁' });
          card.createSpan({ cls: 'swb-gift-text', text: item });
        }
      }

      if (small.length > 0) {
        body.createDiv({ cls: 'swb-sec-label', text: 'Маленькие радости' });
        const smallGrid = body.createDiv({ cls: 'swb-joys-grid' });
        for (const item of small) {
          const row = smallGrid.createDiv({ cls: 'swb-joy-row' });
          row.createSpan({ cls: 'swb-candy-dot' });
          row.createDiv({ cls: 'swb-line', text: item });
        }
      }
    });

    // 7. Мой топ года — 4 ряда по 5 карточек (Страница 7)
    this.registerMarkdownCodeBlockProcessor('swb-my-top', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        data['Заголовок'] || 'Мой топ года',
        data['Подзаголовок'] || 'Разместите ниже обложки лучших фильмов и книг года, составьте топ увлечений и при желании добавьте свою категорию',
        'swb-page-top'
      );

      const cats = [
        ['Любимые книги года', data['Книги']],
        ['Любимые фильмы и сериалы года', data['Фильмы']],
        ['Лучшие увлечения и занятия года', data['Увлечения']],
        [data['Название своей категории'] || 'Своя категория ......................................', data['Своя категория']],
      ];

      for (const [label, rawList] of cats) {
        body.createDiv({ cls: 'swb-sec-label', text: label });
        const row = body.createDiv({ cls: 'swb-posters-row' });
        const items = String(rawList || '').split(',').map((s) => s.trim()).filter(Boolean);
        for (let i = 0; i < 5; i++) {
          const slot = row.createDiv({ cls: 'swb-poster-slot' });
          if (items[i]) {
            const { img, text } = splitImageAndText(items[i]);
            const url = resolveImgSrc(this.app, ctx.sourcePath, img);
            if (url) {
              slot.createEl('img', { cls: 'swb-poster-img', attr: { src: url, alt: text || label } });
            } else {
              slot.createDiv({ cls: 'swb-poster-text', text: text || items[i] });
            }
          }
        }
      }
    });

        // 8. Анализ целей — только заполненные строки с кликабельным прогрессом (Страница 8)
    this.registerMarkdownCodeBlockProcessor('swb-goals-analysis', (src, el, ctx) => {
      const lines = String(src || '').split('\n');
      const goals = [];
      for (const raw of lines) {
        const l = raw.trim();
        if (!l || l.startsWith('//')) continue;
        const m = l.match(/^Цель\s+(\d+)\s*:\s*(.*)$/i);
        if (m) {
          const parts = m[2].split('|').map((s) => s.trim());
          const item = {
            num: Number(m[1]),
            name: parts[0] || '',
            share: parts[1] || '',
            progress: parts[2] || '',
            done: parts[3] || '',
            analysis: parts[4] || '',
          };
          if (item.name || item.share || item.progress || item.done || item.analysis) {
            goals.push(item);
          }
        }
      }

      const body = createSheet(
        el,
        'Анализ целей',
        'Вспомните ваши годовые цели и проанализируйте их по алгоритму без галочек и крестиков',
        'swb-page-analysis'
      );

      if (!goals.length) return;

      const cols = body.createDiv({ cls: 'swb-an-head' });
      cols.createDiv({ text: 'Цель' });
      cols.createDiv({ text: 'Что сделано за год' });
      cols.createDiv({ text: 'Анализ' });

      const pcts = ['25%', '50%', '75%', '100%'];
      for (const g of goals) {
        const i = g.num;
        const row = body.createDiv({ cls: 'swb-an-row' });

        const c1 = row.createDiv({ cls: 'swb-an-col1' });
        c1.createDiv({ cls: 'swb-an-goalbox', text: g.name });

        const renderPills = (label, currentVal, fieldIndex) => {
          c1.createDiv({ cls: 'swb-an-sub', text: label });
          const bar = c1.createDiv({ cls: 'swb-pct-bar' });
          for (const p of pcts) {
            const pill = bar.createSpan({ cls: 'swb-pct-pill' + (currentVal === p ? ' is-active' : ''), text: p });
            pill.addEventListener('click', () => {
              const nextVal = currentVal === p ? '' : p;
              updateBlockLine(
                this.app, ctx, el,
                (line) => new RegExp(`^\\s*Цель\\s+${i}\\s*:`, 'i').test(line),
                (line) => {
                  const idx = line.indexOf(':');
                  const prefix = line.slice(0, idx + 1);
                  const arr = line.slice(idx + 1).split('|').map((s) => s.trim());
                  while (arr.length < 5) arr.push('');
                  arr[fieldIndex] = nextVal;
                  return `${prefix} ${arr.join(' | ')}`;
                }
              );
            });
          }
        };

        renderPills('Пакет акций', g.share, 1);
        renderPills('Прогресс', g.progress, 2);

        const doneBox = row.createDiv({ cls: 'swb-an-box', text: g.done });
        doneBox.setAttribute('data-label', 'Что сделано за год');
        const anBox = row.createDiv({ cls: 'swb-an-box', text: g.analysis });
        anBox.setAttribute('data-label', 'Анализ');
      }
    });

        // 9. Уроки и 7 ключей на 2027 год (Страница 10)
    this.registerMarkdownCodeBlockProcessor('swb-lessons-keys', (src, el) => {
      const lines = String(src || '').split('\n');
      const lessons = [];
      const keys = [];
      let mode = '';
      for (const raw of lines) {
        const l = raw.trim();
        if (!l || l.startsWith('//')) continue;
        if (/^Уроки/i.test(l)) { mode = 'lessons'; continue; }
        if (/^Ключи/i.test(l)) { mode = 'keys'; continue; }
        if (mode === 'lessons') {
          const val = l.replace(/^[-*]\s*/, '').trim();
          if (val) lessons.push(val);
        } else if (mode === 'keys') {
          const m = l.match(/^\d+\.\s*(.*)$/);
          const parts = (m ? m[1] : l).split('|').map((s) => s.trim());
          if (parts[0] || parts[1]) {
            keys.push({ title: parts[0] || '', action: parts[1] || '' });
          }
        }
      }

      const body = createSheet(
        el,
        'Уроки и ключи',
        'Запишите на этой странице ваши открытия и выводы после подведения итогов, а затем выберите топ-7 самых важных пунктов, которые станут ключами на 2027 год',
        'swb-page-keys'
      );

      if (lessons.length > 0) {
        body.createDiv({ cls: 'swb-sec-label', text: 'Уроки и выводы года' });
        const lList = body.createDiv({ cls: 'swb-lessons-list' });
        for (const lesson of lessons) {
          const row = lList.createDiv({ cls: 'swb-joy-row' });
          row.createSpan({ cls: 'swb-candy-dot' });
          row.createDiv({ cls: 'swb-line', text: lesson });
        }
      }

      if (keys.length > 0) {
        body.createDiv({ cls: 'swb-sec-label', text: '7 ключей на 2027 год' });
        const kGrid = body.createDiv({ cls: 'swb-keys-grid' });
        keys.forEach((k, i) => {
          const card = kGrid.createDiv({ cls: `swb-key-card is-pos-${i + 1}` });
          card.createSpan({ cls: 'swb-key-ico', text: '🗝️' });
          const content = card.createDiv({ cls: 'swb-key-content' });
          const l1 = content.createDiv({ cls: 'swb-key-line' });
          l1.createSpan({ text: 'Ключ: ' });
          l1.createSpan({ cls: 'swb-user-val', text: k.title });
          const l2 = content.createDiv({ cls: 'swb-key-line is-sub' });
          l2.createSpan({ text: 'Что конкретно буду делать: ' });
          l2.createSpan({ cls: 'swb-user-val', text: k.action });
        });
      }
    });

    // 10. Видение будущего (Страница 11)
    this.registerMarkdownCodeBlockProcessor('swb-vision', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        data['Заголовок'] || 'Видение будущего',
        data['Подзаголовок'] || 'Сделайте на этой странице визуальную карту вашей жизни мечты, а ниже выделите опорные элементы',
        'swb-page-vision'
      );

      const board = body.createDiv({ cls: 'swb-vision-board' });
      const url = resolveImgSrc(this.app, ctx.sourcePath, data['Карта мечты']);
      if (url) {
        board.createEl('img', { cls: 'swb-vision-img', attr: { src: url, alt: 'Карта жизни мечты' } });
      } else {
        board.createDiv({ cls: 'swb-vision-placeholder', text: 'Вставьте ссылку на коллаж в поле «Карта мечты: ![[...]]»' });
      }

      body.createDiv({ cls: 'swb-sec-label', text: 'Ключевые элементы карты' });
      const elGrid = body.createDiv({ cls: 'swb-vision-elements' });
      for (let i = 1; i <= 6; i++) {
        const item = elGrid.createDiv({ cls: `swb-vel-card is-pos-${i}` });
        item.createSpan({ cls: 'swb-vel-num', text: String(i) });
        item.createSpan({ cls: 'swb-vel-text', text: data[`Элемент ${i}`] || '' });
      }
    });

    // 11. Анализ видения будущего — 3 элемента на лист (Страницы 12 и 13)
    this.registerMarkdownCodeBlockProcessor('swb-vision-analysis', (src, el) => {
      const data = parseKv(src);
      const startNum = parseInt(data['Начать с номера'], 10) || 1;
      const body = createSheet(
        el,
        'Анализ видения будущего',
        'Проанализируйте ключевые элементы, определите, какие чувства вы хотите испытать и какие детали вы можете внедрить в свою жизнь уже сейчас',
        'swb-page-vanalysis'
      );

      for (let idx = 0; idx < 3; idx++) {
        const n = startNum + idx;
        const block = body.createDiv({ cls: 'swb-va-block' });
        block.createDiv({ cls: 'swb-va-num', text: String(n) });

        const cols = block.createDiv({ cls: 'swb-va-cols' });
        const left = cols.createDiv({ cls: 'swb-va-col' });
        left.createDiv({ cls: 'swb-va-q', text: 'Направление из карты жизни мечты' });
        left.createDiv({ cls: 'swb-va-box is-sm', text: data[`${n}. Направление`] || '' });
        left.createDiv({ cls: 'swb-va-q', text: 'Какие чувства я хочу испытать?' });
        left.createDiv({ cls: 'swb-va-box is-md', text: data[`${n}. Чувства`] || '' });
        left.createDiv({ cls: 'swb-va-q', text: 'Как я могу почувствовать это проще?' });
        left.createDiv({ cls: 'swb-va-box is-md', text: data[`${n}. Проще`] || '' });

        const right = cols.createDiv({ cls: 'swb-va-col' });
        right.createDiv({ cls: 'swb-va-q', text: 'Что я могу сделать для достижения?' });
        right.createDiv({ cls: 'swb-va-box is-lg', text: data[`${n}. Действия`] || '' });
        right.createDiv({ cls: 'swb-va-q', text: 'Что мне доступно уже сейчас?' });
        right.createDiv({ cls: 'swb-va-box is-md', text: data[`${n}. Сейчас`] || '' });
      }
    });

    // 12. Карта года — общий план и слово года (Страница 14)
    this.registerMarkdownCodeBlockProcessor('swb-year-plan', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        'Карта года',
        'Составьте здесь общий план на год: пропишите намерение, ключевые направления, вспомните уроки. Это будет ваш маршрутный лист',
        'swb-page-plan'
      );

      body.createDiv({ cls: 'swb-sec-label', text: 'Намерение/слово года' });
      body.createDiv({ cls: 'swb-word-banner', text: data['Слово года'] || '' });

      body.createDiv({ cls: 'swb-sec-label', text: 'Мои цели/направления на год:' });
      const pcts = ['25%', '50%', '75%', '100%'];

      const renderDirCard = (parent, i) => {
        const raw = data[`Направление ${i}`] || '';
        const parts = raw.split('|').map((s) => s.trim());
        const dName = parts[0] || '';
        const dDesc = parts[1] || '';
        const dProg = parts[2] || '';

        const card = parent.createDiv({ cls: 'swb-dir-card' });
        card.createDiv({ cls: 'swb-dir-lbl', text: 'Направление' });
        card.createDiv({ cls: 'swb-dir-name', text: dName });
        card.createDiv({ cls: 'swb-dir-lbl', text: 'Описание' });
        card.createDiv({ cls: 'swb-dir-desc', text: dDesc });
        card.createDiv({ cls: 'swb-dir-lbl', text: 'Прогресс' });
        const bar = card.createDiv({ cls: 'swb-pct-bar' });
        for (const p of pcts) {
          const pill = bar.createSpan({ cls: 'swb-pct-pill' + (dProg === p ? ' is-active' : ''), text: p });
          pill.addEventListener('click', () => {
            const nextVal = dProg === p ? '' : p;
            updateBlockLine(
              this.app, ctx, el,
              (line) => new RegExp(`^\\s*Направление\\s+${i}\\s*:`, 'i').test(line),
              (line) => {
                const idx = line.indexOf(':');
                const prefix = line.slice(0, idx + 1);
                const arr = line.slice(idx + 1).split('|').map((s) => s.trim());
                while (arr.length < 3) arr.push('');
                arr[2] = nextVal;
                return `${prefix} ${arr.join(' | ')}`;
              }
            );
          });
        }
      };

      const rowTop = body.createDiv({ cls: 'swb-dir-row-2' });
      renderDirCard(rowTop, 1);
      renderDirCard(rowTop, 2);

      const rowBot = body.createDiv({ cls: 'swb-dir-row-3' });
      renderDirCard(rowBot, 3);
      renderDirCard(rowBot, 4);
      renderDirCard(rowBot, 5);

      const q1 = body.createDiv({ cls: 'swb-q-block' });
      q1.createDiv({ cls: 'swb-q-title', text: 'В каком состоянии и настроении я хочу провести этот год?' });
      renderLines(q1, data['Состояние'], 3);

      const q2 = body.createDiv({ cls: 'swb-q-block' });
      q2.createDiv({ cls: 'swb-q-title', text: 'Какие уроки прошлого года я хочу использовать в этом?' });
      renderLines(q2, data['Уроки'], 3);
    });

    // 13. Разбор видения — дороги, указатель «Я сейчас», путевые столбы (Страницы 15–16)
    this.registerMarkdownCodeBlockProcessor('swb-vision-breakdown', (src, el) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        'Разбор видения',
        'Ниже вы можете расписать подробнее отдельное направление, а также продумать, каким путем вы можете к нему отправиться',
        'swb-page-vbreak'
      );

      body.createDiv({ cls: 'swb-sec-label', text: 'Мое видение' });
      body.createDiv({ cls: 'swb-word-banner', text: data['Видение'] || '' });

      body.createDiv({ cls: 'swb-sec-label', text: 'Открытые дороги' });
      body.createDiv({ cls: 'swb-sec-sub', text: 'Какие пути к видению вы сейчас видите?' });

      const roads = body.createDiv({ cls: 'swb-roads-grid' });
      for (let i = 1; i <= 3; i++) {
        const rCol = roads.createDiv({ cls: `swb-road-col is-road-${i}` });
        renderLines(rCol, data[`Дорога ${i}`], 6);
      }

      const signWrap = body.createDiv({ cls: 'swb-signpost-wrap' });
      signWrap.createDiv({ cls: 'swb-signpost', text: 'Я сейчас' });

      const bottomCols = body.createDiv({ cls: 'swb-vbreak-bottom' });

      const leftCol = bottomCols.createDiv();
      leftCol.createDiv({ cls: 'swb-sec-label', text: 'Путевые столбы' });
      leftCol.createDiv({ cls: 'swb-sec-sub', text: 'По каким признакам вы поймете, что двигаетесь в правильном направлении?' });
      for (let i = 1; i <= 4; i++) {
        leftCol.createDiv({ cls: 'swb-wooden-sign', text: data[`Столб ${i}`] || '' });
      }

      const rightCol = bottomCols.createDiv();
      rightCol.createDiv({ cls: 'swb-sec-label', text: 'Открытия и дары' });
      rightCol.createDiv({ cls: 'swb-sec-sub', text: 'Неожиданные открытия и подарки, которые встретятся на вашем пути' });
      const giftsGrid = rightCol.createDiv({ cls: 'swb-vbreak-gifts' });
      for (let i = 1; i <= 8; i++) {
        const gCard = giftsGrid.createDiv({ cls: 'swb-vbreak-gift' });
        gCard.createSpan({ cls: 'swb-vbreak-star', text: '✦' });
        gCard.createSpan({ cls: 'swb-user-val', text: data[`Дар ${i}`] || '' });
      }
    });

    // 14. Разбор цели — критерии, 16 интерактивных задач, помощники и ключи (Страницы 17–19)
    this.registerMarkdownCodeBlockProcessor('swb-goal-breakdown', (src, el, ctx) => {
      const lines = String(src || '').split('\n');
      let goalName = '';
      let criteria = '';
      const tasks = [];
      const helpers = [];
      const keys = [];
      let mode = '';

      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].trim();
        if (!l || l.startsWith('//')) continue;
        if (l.startsWith('Цель:')) { goalName = l.slice(5).trim(); mode = ''; }
        else if (l.startsWith('Критерии:')) { criteria = l.slice(9).trim(); mode = ''; }
        else if (/^Шаги/i.test(l)) { mode = 'tasks'; }
        else if (/^Помощники/i.test(l)) { mode = 'helpers'; }
        else if (/^Ключи/i.test(l)) { mode = 'keys'; }
        else if (mode === 'tasks') {
          const m = l.match(/^-\s*\[([ xX])\]\s*(.*)$/);
          if (m) tasks.push({ done: m[1].toLowerCase() === 'x', text: m[2].trim(), raw: lines[i] });
          else tasks.push({ done: false, text: l.replace(/^-\s*/, ''), raw: lines[i] });
        } else if (mode === 'helpers') {
          helpers.push(l.replace(/^[-*]\s*/, '').trim());
        } else if (mode === 'keys') {
          keys.push(l.replace(/^[-*]\s*/, '').trim());
        }
      }

      const body = createSheet(
        el,
        'Разбор цели',
        'Если же вы выбираете для себя конкретные цели, распишите их на этой странице',
        'swb-page-gbreak'
      );

      body.createDiv({ cls: 'swb-sec-label', text: 'Моя цель' });
      body.createDiv({ cls: 'swb-word-banner', text: goalName });

      body.createDiv({ cls: 'swb-sec-label', text: 'Критерии достижения' });
      body.createDiv({ cls: 'swb-sec-sub', text: 'Как я пойму, что цель достигнута?' });
      renderLines(body, criteria, 3);

      body.createDiv({ cls: 'swb-sec-label', text: 'Шаги и задачи по цели' });
      const tGrid = body.createDiv({ cls: 'swb-tasks-grid' });
      for (let i = 0; i < 16; i++) {
        const t = tasks[i];
        const row = tGrid.createDiv({ cls: 'swb-task-row' + (t?.done ? ' is-done' : '') });
        const cb = row.createSpan({ cls: 'swb-task-cb', text: t?.done ? '✓' : '' });
        row.createDiv({ cls: 'swb-line', text: t?.text || '' });
        if (t) {
          cb.addEventListener('click', () => {
            const nextDone = !t.done;
            updateBlockLine(
              this.app, ctx, el,
              (line) => line === t.raw,
              (line) => line.replace(/\[[ xX]\]/, nextDone ? '[x]' : '[ ]')
            );
          });
        }
      }

      const botCols = body.createDiv({ cls: 'swb-gbreak-bottom' });

      const cLeft = botCols.createDiv();
      cLeft.createDiv({ cls: 'swb-sec-label', text: 'Что мне поможет?' });
      cLeft.createDiv({ cls: 'swb-sec-sub', text: 'Что у меня уже есть для движения к этой цели' });
      for (let i = 0; i < 4; i++) {
        const b = cLeft.createDiv({ cls: 'swb-gbreak-card' });
        b.createSpan({ cls: 'swb-vbreak-star', text: '✦' });
        b.createSpan({ cls: 'swb-user-val', text: helpers[i] || '' });
      }

      const cRight = botCols.createDiv();
      cRight.createDiv({ cls: 'swb-sec-label', text: 'Ключи прошлого года' });
      cRight.createDiv({ cls: 'swb-sec-sub', text: 'Какие уроки прошлого года я могу использовать' });
      for (let i = 0; i < 4; i++) {
        const b = cRight.createDiv({ cls: 'swb-gbreak-card' });
        b.createSpan({ cls: 'swb-key-mini', text: '🗝️' });
        b.createSpan({ cls: 'swb-user-val', text: keys[i] || '' });
      }
    });

    // 15. Годовая загрузка (Страница 20)
    this.registerMarkdownCodeBlockProcessor('swb-year-load', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        'Годовая загрузка',
        'Распишите в общих чертах ваши планы на год в календаре и составьте примерный прогноз сильных и слабых периодов, используя карту ритмов прошлого года',
        'swb-page-load'
      );

      const strip = body.createDiv({ cls: 'swb-load-strip' });
      const states = ['', 'high', 'mid', 'low'];
      const labels = { '': 'обычно', high: 'подъём / пик', mid: 'ровный темп', low: 'отдых / спад' };

      SWB_MONTHS_SHORT.forEach((mShort, idx) => {
        const mFull = SWB_MONTHS[idx];
        const raw = data[mFull] || '';
        const parts = raw.split('|').map((s) => s.trim());
        const level = states.includes(parts[0]) ? parts[0] : '';

        const cell = strip.createDiv({ cls: `swb-load-cell ${level ? 'is-' + level : ''}`, text: mShort });
        cell.setAttribute('title', `${mFull}: ${labels[level]} (кликните, чтобы изменить)`);
        cell.addEventListener('click', () => {
          const next = states[(states.indexOf(level) + 1) % states.length];
          updateBlockLine(
            this.app, ctx, el,
            (line) => new RegExp(`^\\s*${mFull}\\s*:`, 'i').test(line),
            (line) => {
              const i = line.indexOf(':');
              const arr = line.slice(i + 1).split('|').map((s) => s.trim());
              const planText = arr.length > 1 ? arr.slice(1).join(' | ') : (states.includes(arr[0]) ? '' : arr[0]);
              return `${mFull}: ${next} | ${planText}`;
            }
          );
        });
      });

      const cal = body.createDiv({ cls: 'swb-load-cal' });
      SWB_MONTHS.forEach((mFull) => {
        const raw = data[mFull] || '';
        const parts = raw.split('|').map((s) => s.trim());
        const planText = parts.length > 1 ? parts.slice(1).join(' | ') : (states.includes(parts[0]) ? '' : parts[0]);

        const cell = cal.createDiv({ cls: 'swb-cal-cell' });
        cell.createDiv({ cls: 'swb-cal-head', text: mFull });
        const content = cell.createDiv({ cls: 'swb-cal-body' });
        for (const row of String(planText || '').split(/\\n|\n/)) {
          if (row.trim()) content.createDiv({ cls: 'swb-cal-item', text: row.trim() });
        }
      });
    });

    // 16. Планирование периода (Страница 21)
    this.registerMarkdownCodeBlockProcessor('swb-period-plan', (src, el, ctx) => {
      const data = parseKv(src);
      const body = createSheet(
        el,
        'Планирование периода',
        'Здесь вы можете расписать ваш предстоящий период: основные направления, задачи, общее намерение',
        'swb-page-period'
      );

      const topRow = body.createDiv({ cls: 'swb-period-top' });

      const infoCard = topRow.createDiv({ cls: 'swb-period-info' });
      infoCard.createDiv({ cls: 'swb-period-pill', text: 'Мой период' });
      const f1 = infoCard.createDiv({ cls: 'swb-period-field' });
      f1.createSpan({ text: 'Даты: ' });
      f1.createSpan({ cls: 'swb-user-val', text: data['Даты'] || '' });
      const f2 = infoCard.createDiv({ cls: 'swb-period-field' });
      f2.createSpan({ text: 'Намерение на период: ' });
      f2.createSpan({ cls: 'swb-user-val', text: data['Намерение'] || '' });
      const f3 = infoCard.createDiv({ cls: 'swb-period-field' });
      f3.createSpan({ text: 'Как будет называться моя новая глава: ' });
      f3.createSpan({ cls: 'swb-user-val', text: data['Новая глава'] || '' });

      const moodCard = topRow.createDiv({ cls: 'swb-period-mood' });
      const moodUrl = resolveImgSrc(this.app, ctx.sourcePath, data['Карта вдохновения']);
      if (moodUrl) {
        moodCard.createEl('img', { cls: 'swb-mood-img', attr: { src: moodUrl, alt: 'Карта вдохновения' } });
      } else {
        moodCard.createSpan({ text: 'Карта вдохновения' });
      }

      for (let i = 1; i <= 3; i++) {
        const raw = data[`Цель ${i}`] || '';
        const { img, text } = splitImageAndText(raw);
        const parts = text.split('|').map((s) => s.trim());
        const gTitle = parts[0] || '';
        const gSteps = parts[1] || '';

        const card = body.createDiv({ cls: 'swb-period-goal' });
        const circle = card.createDiv({ cls: 'swb-circle-photo' });
        const url = resolveImgSrc(this.app, ctx.sourcePath, img);
        if (url) {
          circle.createEl('img', { cls: 'swb-photo-img', attr: { src: url, alt: `Цель ${i}` } });
        } else {
          circle.createSpan({ cls: 'swb-photo-hint', text: '📷' });
        }

        const gBody = card.createDiv({ cls: 'swb-period-goal-body' });
        const gl1 = gBody.createDiv({ cls: 'swb-period-gline' });
        gl1.createSpan({ text: 'Цель/направление: ' });
        gl1.createSpan({ cls: 'swb-user-val', text: gTitle });
        const gl2 = gBody.createDiv({ cls: 'swb-period-gline is-sub' });
        gl2.createSpan({ text: 'Что мне нужно сделать, чтобы туда прийти: ' });
        gl2.createSpan({ cls: 'swb-user-val', text: gSteps });
      }

      body.createDiv({ cls: 'swb-sec-label', text: 'Какие уроки прошлого года я использую' });
      const lessonsGrid = body.createDiv({ cls: 'swb-period-lessons' });
      const lLeft = lessonsGrid.createDiv();
      const lRight = lessonsGrid.createDiv();
      const lItems = String(data['Уроки'] || '').split(/\\n|\n/).map((s) => s.trim()).filter(Boolean);
      renderLines(lLeft, lItems.slice(0, 4).join('\n'), 4);
      renderLines(lRight, lItems.slice(4, 8).join('\n'), 4);
    });
  }
};
