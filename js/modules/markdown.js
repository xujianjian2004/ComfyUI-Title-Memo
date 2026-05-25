import { INLINE_RE, isChinese, isCJKLike, isForbidStart, isBreak, isPunct, CJK_PUNCT } from "./constants.js";
import { hexToRGBA } from "./utils.js";

export function parseInline(raw, baseAttrs) {
    const tokens = [];
    let last = 0;
    let i = 0;

    while (i < raw.length) {
        let matched = false;

        if (raw[i] === '\\' && i + 1 < raw.length) {
            const next = raw[i + 1];
            if (/[*`#~\[\]()\\!_]/.test(next)) {
                if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                pushText(next, baseAttrs, tokens);
                i += 2; last = i;
                matched = true;
            }
        }

        if (!matched && i + 1 < raw.length && raw[i] === '!' && raw[i+1] === '[') {
            const altStart = i + 2;
            const altEnd = raw.indexOf(']', altStart);
            if (altEnd !== -1 && altEnd + 1 < raw.length && raw[altEnd + 1] === '(') {
                const urlStart = altEnd + 2;
                const urlEnd = raw.indexOf(')', urlStart);
                if (urlEnd !== -1) {
                    if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                    const altText = raw.slice(altStart, altEnd);
                    const imgRaw = raw.slice(urlStart, urlEnd).trim();
                    const imgUrl = imgRaw.replace(/\s+["'][^"']*["']\s*$/, '').trim();
                    pushText(`[图片: ${altText}]`, { ...baseAttrs, image: true, url: imgUrl, altText: altText }, tokens);
                    last = urlEnd + 1;
                    i = last;
                    matched = true;
                }
            }
        }

        if (!matched && raw[i] === '<') {
            const rest = raw.slice(i);
            if (rest.startsWith('<!--')) {
                const closeIdx = raw.indexOf('-->', i + 4);
                if (closeIdx !== -1) {
                    if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                    last = closeIdx + 3; i = last; matched = true;
                }
            }
            if (!matched && /^<img\s/i.test(rest)) {
                const closeIdx = raw.indexOf('>', i);
                if (closeIdx !== -1) {
                    if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                    const tag = raw.slice(i, closeIdx + 1);
                    const srcM = tag.match(/src=["']([^"']+)["']/i);
                    const altM = tag.match(/alt=["']([^"']*)["']/i);
                    const widthM = tag.match(/width=["'](\d+(?:\.\d+)?%?)["']/i);
                    const heightM = tag.match(/height=["'](\d+(?:\.\d+)?)["']/i);
                    if (srcM) {
                        const imgUrl = srcM[1];
                        const altText = altM ? altM[1] : 'img';
                        const imgWidth = widthM ? widthM[1] : null;
                        const imgHeight = heightM ? parseFloat(heightM[1]) : null;
                        pushText(`[图片: ${altText}]`, { ...baseAttrs, image: true, url: imgUrl, altText, imgWidth, imgHeight }, tokens);
                    }
                    last = closeIdx + 1; i = last; matched = true;
                }
            }
            if (!matched && /^<https?:\/\//i.test(rest)) {
                const closeIdx = raw.indexOf('>', i);
                if (closeIdx !== -1) {
                    if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                    const url = raw.slice(i + 1, closeIdx);
                    pushText(url, { ...baseAttrs, link: true, url }, tokens);
                    last = closeIdx + 1; i = last; matched = true;
                }
            }
        }

        if (!matched && raw[i] === '<' && raw.slice(i, i+3) === '<u>') {
            const closeIdx = raw.indexOf('</u>', i + 3);
            if (closeIdx !== -1) {
                if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                pushText(raw.slice(i + 3, closeIdx), { ...baseAttrs, underline: true }, tokens);
                last = closeIdx + 4;
                i = last;
                matched = true;
            }
        }

        if (!matched) {
            INLINE_RE.lastIndex = i;
            const m = INLINE_RE.exec(raw);
            if (m && m.index === i) {
                if (i > last) pushText(raw.slice(last, i), baseAttrs, tokens);
                if (m[1])       pushText(m[2],  { ...baseAttrs, bold: true,  italic: true  }, tokens);
                else if (m[3])  pushText(m[4],  { ...baseAttrs, bold: true                 }, tokens);
                else if (m[5])  pushText(m[6],  { ...baseAttrs, italic: true               }, tokens);
                else if (m[7])  pushText(m[7],  { ...baseAttrs, strike: true               }, tokens);
                else if (m[8])  pushText(m[8],  { ...baseAttrs, mark: true                 }, tokens);
                else if (m[9])  pushText(m[9],  { ...baseAttrs, sup: true                  }, tokens);
                else if (m[10]) pushText(m[10], { ...baseAttrs, sub: true                  }, tokens);
                else if (m[11]) pushText(m[11], { ...baseAttrs, code: true                 }, tokens);
                else if (m[12]) pushText(m[12], { ...baseAttrs, link: true, url: m[13].trim().replace(/\s+["'][^\"']*["']\s*$/, '').trim() }, tokens);
                else if (m[14]) pushText(m[14], { ...baseAttrs, link: true, url: m[14]     }, tokens);
                else if (m[15]) pushText(m[15], { ...baseAttrs, link: true, url:'https://'+m[15] }, tokens);
                last = m.index + m[0].length;
                i = last;
                matched = true;
            }
        }

        if (!matched) i++;
    }

    if (last < raw.length) pushText(raw.slice(last), baseAttrs, tokens);
    return tokens;
}

function pushText(str, attrs, out) {
    for (const ch of str) out.push({ ch, ...attrs });
}

export function buildTokenList(text) {
    const base = { bold:false, italic:false, strike:false, code:false, link:false, image:false, altText:null, url:null, mark:false, sup:false, sub:false, underline:false,
                   isHeading:false, headingLevel:0, isList:false, isListMarker:false,
                   isOrderedList:false, isQuote:false, quoteLevel:0, isHr:false, isCodeBlock:false,
                   isTaskList:false, isChecked:false, nestLevel:0 };
    const all = [];
    const lines = text.split('\n');
    let inCodeBlock = false;
    let _inQuoteCode = false;

    for (let li = 0; li < lines.length; li++) {
        const raw = lines[li];
        if (li > 0) all.push({ ch:'\n', ...base });

        if (/^`{3,}/.test(raw)) {
            inCodeBlock = !inCodeBlock;
            continue;
        }
        if (inCodeBlock) {
            for (const ch of (raw || ' ')) all.push({ ch, ...base, isCodeBlock:true, code:true });
            continue;
        }

        if (/^(\s*[-*_]){3,}\s*$/.test(raw) && raw.trim().length >= 3) {
            all.push({ ch:'\u2500', ...base, isHr:true });
            continue;
        }

        const hm = raw.match(/^(#{1,6})\s+(.*)/);
        if (hm) {
            const lvl = hm[1].length;
            const toks = parseInline(hm[2], { ...base, isHeading:true, headingLevel:lvl, bold:true });
            all.push(...toks);
            continue;
        }

        const qm = raw.match(/^((?:>\s*)+)(.*)/);
        if (qm) {
            const qLevel = (qm[1].match(/>/g) || []).length;
            const inner = qm[2];
            const qBase = { ...base, isQuote:true, quoteLevel:qLevel };

            // 引用内的代码块围栏
            if (/^`{3,}/.test(inner)) {
                _inQuoteCode = !_inQuoteCode;
                continue;
            }
            if (_inQuoteCode) {
                for (const ch of (inner || ' ')) all.push({ ch, ...qBase, isCodeBlock:true, code:true });
                continue;
            }
            if (/^(#{1,6})\s/.test(inner)) {
                const hm2 = inner.match(/^(#{1,6})\s+(.*)/);
                if (hm2) {
                    const lvl = hm2[1].length;
                    const toks = parseInline(hm2[2], { ...qBase, isHeading:true, headingLevel:lvl, bold:true });
                    if (toks.length === 0) all.push({ ch:'\u00a0', ...qBase });
                    else all.push(...toks);
                }
            } else if (/^\d+\.\s/.test(inner)) {
                const olm2 = inner.match(/^([ \t]*)(\d+)\.\s(.*)/);
                if (olm2) {
                    const nestLevel = Math.floor((olm2[1].length) / 2);
                    const marker = `${olm2[2]}. `;
                    for (const ch of marker) all.push({ ch, ...qBase, isOrderedList:true, isListMarker:true, nestLevel });
                    const toks = parseInline(olm2[3], { ...qBase, isOrderedList:true, nestLevel });
                    all.push(...toks);
                }
            } else if (/^([ \t]*([-*])\s)(\[([xX ]?)\])\s/.test(inner)) {
                const lm2 = inner.match(/^([ \t]*([-*])\s)(\[([xX ]?)\])\s(.*)/);
                if (lm2) {
                    const nestLevel = Math.floor((lm2[1].replace(/\t/g, '    ').replace(/[-*]\s$/, '').length) / 2);
                    const isChecked = lm2[4].toLowerCase() === 'x';
                    all.push({ ch: '\u2610', ...qBase, isList:true, isListMarker:true, isTaskList:true, isChecked, nestLevel });
                    all.push({ ch: ' ', ...qBase, isList:true, nestLevel });
                    const toks = parseInline(lm2[5], { ...qBase, isList:true, isTaskList:true, isChecked, nestLevel });
                    all.push(...toks);
                }
            } else if (/^([ \t]*[-*])\s/.test(inner)) {
                const simpleLm2 = inner.match(/^([ \t]*([-*])\s)(.*)/);
                if (simpleLm2 && simpleLm2[3]) {
                    const nestLevel = Math.floor((simpleLm2[1].replace(/\t/g, '    ').replace(/[-*]\s$/, '').length) / 2);
                    const bullet = nestLevel === 0 ? '•' : nestLevel === 1 ? '◦' : '▪';
                    all.push({ ch: bullet, ...qBase, isList:true, isListMarker:true, nestLevel });
                    all.push({ ch: ' ', ...qBase, isList:true, nestLevel });
                    const toks = parseInline(simpleLm2[3], { ...qBase, isList:true, nestLevel });
                    all.push(...toks);
                }
            } else {
                const toks = parseInline(inner, qBase);
                if (toks.length === 0) all.push({ ch: '\u00a0', ...qBase });
                else all.push(...toks);
            }
            continue;
        }

        const olm = raw.match(/^([ \t]*)(\d+)\.\s(.*)/);
        if (olm) {
            const nestLevel = Math.floor((olm[1].replace(/\t/g, '    ').length) / 2);
            const marker = `${olm[2]}. `;
            for (const ch of marker) all.push({ ch, ...base, isOrderedList:true, isListMarker:true, nestLevel });
            const toks = parseInline(olm[3], { ...base, isOrderedList:true, nestLevel });
            all.push(...toks);
            continue;
        }

        const lm = raw.match(/^([ \t]*([-*])\s)(\[([xX ]?)\])\s(.*)/);
        if (lm) {
            const nestLevel = Math.floor((lm[1].replace(/\t/g, '    ').replace(/[-*]\s$/, '').length) / 2);
            const isChecked = lm[4].toLowerCase() === 'x';
            all.push({ ch: '\u2610', ...base, isList:true, isListMarker:true, isTaskList:true, isChecked, nestLevel });
            all.push({ ch: ' ', ...base, isList:true, nestLevel });
            const toks = parseInline(lm[5], { ...base, isList:true, isTaskList:true, isChecked, nestLevel });
            all.push(...toks);
            continue;
        }

        const simpleLm = raw.match(/^([ \t]*([-*])\s)(.*)/);
        if (simpleLm && simpleLm[3]) {
            const nestLevel = Math.floor((simpleLm[1].replace(/\t/g, '    ').replace(/[-*]\s$/, '').length) / 2);
            const bullet = nestLevel === 0 ? '•' : nestLevel === 1 ? '◦' : '▪';
            all.push({ ch: bullet, ...base, isList:true, isListMarker:true, nestLevel });
            all.push({ ch: ' ', ...base, isList:true, nestLevel });
            const toks = parseInline(simpleLm[3], { ...base, isList:true, nestLevel });
            all.push(...toks);
            continue;
        }

        all.push(...parseInline(raw, { ...base }));
    }
    return all;
}

export function wrapChars(ctx, chars, maxW, baseFontSize, baseFont) {
    if (!chars.length) return [[]];
    const getFont = (c) => {
        const fs = c.isHeading ? Math.round(baseFontSize * (1 + (6 - c.headingLevel) * 0.15 + 0.1)) : baseFontSize;
        const fw = c.bold ? 'bold' : 'normal';
        const fi = c.italic ? 'italic ' : '';
        return `${fi}${fw} ${fs}px ${baseFont}`;
    };
    const _wCache = new Map();
    const measureCh = (tok) => {
        const f = getFont(tok);
        const key = f + tok.ch;
        if (_wCache.has(key)) return _wCache.get(key);
        if (ctx.font !== f) ctx.font = f;
        const w = ctx.measureText(tok.ch).width;
        _wCache.set(key, w);
        return w;
    };
    const charWidths = chars.map(measureCh);

    const lines = []; let line = []; let lineW = 0; let lineStart = 0;
    for (let i = 0; i < chars.length; i++) {
        const c = chars[i]; const cw = charWidths[i];
        if (c.ch === '\n') {
            lines.push(line); line = []; lineW = 0; lineStart = i + 1;
            continue;
        }
        if (lineW + cw > maxW && line.length > 0) {
            if (isCJKLike(c.ch)) {
                lines.push(line); line = [c]; lineW = cw; lineStart = i;
            } else {
                let cjk = -1;
                for (let k = line.length-1; k >= 0; k--) { if (isCJKLike(line[k].ch)) { cjk=k; break; } }
                if (cjk >= 0) {
                    lines.push(line.slice(0, cjk+1));
                    line = [...line.slice(cjk+1), c];
                    const newLineStart = lineStart + cjk + 1;
                    lineW = line.reduce((s, _t, idx) => s + (charWidths[newLineStart + idx] ?? measureCh(_t)), 0);
                    lineStart = newLineStart;
                } else {
                    const lim = Math.min(20, line.length); let bp = -1;
                    for (let j = line.length-1; j >= line.length-lim; j--) { if (isBreak(line[j].ch)) { bp=j; break; } }
                    if (bp >= 0) {
                        lines.push(line.slice(0, bp+1));
                        line = [...line.slice(bp+1), c];
                        if (line.length > 0 && isPunct(line[0].ch)) {
                            let pe = 0;
                            while (pe < line.length && isPunct(line[pe].ch)) pe++;
                            lines[lines.length-1] = [...lines[lines.length-1], ...line.slice(0,pe)];
                            line = line.slice(pe);
                        }
                        const newLineStart = lineStart + bp + 1;
                        lineW = line.reduce((s, _t, idx) => s + (charWidths[newLineStart + idx] ?? measureCh(_t)), 0);
                        lineStart = newLineStart;
                    } else if (isPunct(c.ch)) {
                        lines.push([...line, c]); line = []; lineW = 0; lineStart = i + 1;
                    } else {
                        lines.push(line); line = [c]; lineW = cw; lineStart = i;
                    }
                }
            }
            for (let fix = 0; fix < 20 && line.length > 0 && isForbidStart(line[0].ch) && lines.length > 0; fix++) {
                const prev = lines[lines.length-1];
                if (!prev || prev.length <= 1) break;
                const last = prev[prev.length-1];
                if (isCJKLike(last.ch)) {
                    line = [last, ...line]; lines[lines.length-1] = prev.slice(0,-1);
                    lineStart--;
                } else if (!isBreak(last.ch)) {
                    let ws = prev.length-1;
                    while (ws > 0 && !isBreak(prev[ws-1].ch)) ws--;
                    if (ws === 0) {
                        line = [last,...line]; lines[lines.length-1] = prev.slice(0,-1);
                        lineStart--;
                    } else {
                        line = [...prev.slice(ws),...line]; lines[lines.length-1] = prev.slice(0,ws);
                        lineStart -= (prev.length - ws);
                    }
                } else break;
            }
        } else { line.push(c); lineW += cw; }
    }
    if (line.length > 0) lines.push(line);
    return lines.length ? lines : [[]];
}

export function parseTextBlocks(text) {
    const rawLines = text.split('\n');
    const blocks = [];
    let i = 0;
    while (i < rawLines.length) {
        if (
            /^\s*\|.+\|/.test(rawLines[i]) &&
            i + 1 < rawLines.length &&
            /^\s*\|[\s|:\-]+\|/.test(rawLines[i + 1])
        ) {
            const tableLines = [];
            while (i < rawLines.length && /^\s*\|.+\|/.test(rawLines[i])) {
                tableLines.push(rawLines[i]);
                i++;
            }
            const parseRow = (line) =>
                line.replace(/^\s*\|/, '').replace(/\|\s*$/, '')
                    .split('|').map(c => c.trim());
            const headers = parseRow(tableLines[0]);
            const sepRow  = tableLines[1] ? parseRow(tableLines[1]) : [];
            const aligns  = sepRow.map(s => {
                if (/^:-+:$/.test(s)) return 'center';
                if (/^-+:$/.test(s))  return 'right';
                return 'left';
            });
            const rows = tableLines.slice(2).map(parseRow);
            blocks.push({ type: 'table', headers, aligns, rows });
        } else {
            const textLines = [];
            while (
                i < rawLines.length &&
                !(
                    /^\s*\|.+\|/.test(rawLines[i]) &&
                    i + 1 < rawLines.length &&
                    /^\s*\|[\s|:\-]+\|/.test(rawLines[i + 1])
                )
            ) {
                textLines.push(rawLines[i]);
                i++;
            }
            const t = textLines.join('\n');
            if (t.trim()) blocks.push({ type: 'text', text: t });
            else if (blocks.length && blocks[blocks.length-1].type !== 'table')
                blocks.push({ type: 'text', text: t });
        }
    }
    return blocks;
}

export function measureTable(ctx, table, availW, fontSize, uiFont) {
    const pad    = Math.max(4, fontSize * 0.35);
    const rowH   = Math.round(fontSize * 1.55);
    const headH  = Math.round(fontSize * 1.7);
    const cols   = table.headers.length;
    if (!cols) return { colWidths:[], rowHeight:rowH, headerHeight:headH, totalHeight:headH };

    ctx.font = `bold ${fontSize}px ${uiFont}`;
    const naturalW = table.headers.map(h => ctx.measureText(h).width + pad * 2);
    ctx.font = `${fontSize}px ${uiFont}`;
    for (const row of table.rows) {
        for (let c = 0; c < cols; c++) {
            const cell = row[c] || '';
            const w = ctx.measureText(cell).width + pad * 2;
            if (w > naturalW[c]) naturalW[c] = w;
        }
    }

    const totalNat = naturalW.reduce((a, b) => a + b, 0);
    const colWidths = naturalW.map(w => (w / totalNat) * availW);

    const totalHeight = headH + rowH * table.rows.length;
    return { colWidths, rowHeight: rowH, headerHeight: headH, totalHeight, pad };
}

export function drawTable(ctx, table, x, y, availW, fontSize, uiFont, fontColor) {
    if (!table.headers.length) return y;
    const { colWidths, rowHeight, headerHeight, totalHeight, pad } =
        measureTable(ctx, table, availW, fontSize, uiFont);

    const headerBg = hexToRGBA(fontColor, 0.15);
    const rowBg1   = hexToRGBA(fontColor, 0.05);
    const borderC  = hexToRGBA(fontColor, 0.35);

    ctx.save();
    ctx.textBaseline = 'middle';

    ctx.fillStyle = headerBg;
    ctx.fillRect(x, y, colWidths.reduce((a,b)=>a+b,0), headerHeight);

    ctx.font = `bold ${fontSize}px ${uiFont}`;
    ctx.fillStyle = fontColor;
    ctx.textAlign = 'left';
    let cx = x;
    for (let c = 0; c < table.headers.length; c++) {
        const cw      = colWidths[c];
        const align   = table.aligns[c] || 'left';
        const textW   = ctx.measureText(table.headers[c]).width;
        const tx = align === 'center' ? cx + (cw - textW) / 2
                 : align === 'right'  ? cx + cw - pad - textW
                 :                      cx + pad;
        ctx.fillText(table.headers[c], tx, y + headerHeight / 2);
        cx += cw;
    }

    ctx.font = `${fontSize}px ${uiFont}`;
    for (let r = 0; r < table.rows.length; r++) {
        const rowY = y + headerHeight + r * rowHeight;
        if (r % 2 === 0) {
            ctx.fillStyle = rowBg1;
            ctx.fillRect(x, rowY, colWidths.reduce((a,b)=>a+b,0), rowHeight);
        }
        cx = x;
        for (let c = 0; c < table.headers.length; c++) {
            const cw = colWidths[c];
            const cell = table.rows[r][c] || '';
            const align = table.aligns[c] || 'left';
            const cellToks = parseInline(cell, {
                bold:false, italic:false, strike:false, code:false, link:false, url:null,
                isHeading:false, headingLevel:0, isList:false, isListMarker:false,
                isOrderedList:false, isQuote:false, quoteLevel:0, isHr:false, isCodeBlock:false, nestLevel:0
            });
            let totalCellW = 0;
            for (const tok of cellToks) {
                const f = tok.bold ? `bold ${fontSize}px ${uiFont}`
                        : tok.italic ? `italic ${fontSize}px ${uiFont}`
                        : tok.code ? `${fontSize}px "Consolas","Courier New",monospace`
                        : `${fontSize}px ${uiFont}`;
                ctx.font = f;
                totalCellW += ctx.measureText(tok.ch).width;
            }
            let tx = align === 'center' ? cx + (cw - totalCellW) / 2
                   : align === 'right'  ? cx + cw - pad - totalCellW
                   :                      cx + pad;
            ctx.textAlign = 'left';
            for (const tok of cellToks) {
                const f = tok.bold   ? `bold ${fontSize}px ${uiFont}`
                        : tok.italic ? `italic ${fontSize}px ${uiFont}`
                        : tok.code   ? `${fontSize}px "Consolas","Courier New",monospace`
                        : `${fontSize}px ${uiFont}`;
                ctx.font = f;
                const cw2 = ctx.measureText(tok.ch).width;
                ctx.fillStyle = tok.link ? "#4a9eff" : fontColor;
                ctx.fillText(tok.ch, tx, rowY + rowHeight / 2);
                if (tok.strike) {
                    ctx.beginPath();
                    ctx.moveTo(tx, rowY + rowHeight / 2 + fontSize * 0.05);
                    ctx.lineTo(tx + cw2, rowY + rowHeight / 2 + fontSize * 0.05);
                    ctx.strokeStyle = fontColor; ctx.lineWidth = 1; ctx.stroke();
                }
                tx += cw2;
            }
            cx += cw;
        }
    }

    const tableW = colWidths.reduce((a,b)=>a+b,0);
    const tableH = headerHeight + rowHeight * table.rows.length;
    ctx.strokeStyle = borderC;
    ctx.lineWidth   = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, tableW, tableH);

    cx = x;
    for (let c = 0; c < colWidths.length - 1; c++) {
        cx += colWidths[c];
        ctx.beginPath();
        ctx.moveTo(cx + 0.5, y);
        ctx.lineTo(cx + 0.5, y + tableH);
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(x, y + headerHeight + 0.5);
    ctx.lineTo(x + tableW, y + headerHeight + 0.5);
    ctx.stroke();
    for (let r = 1; r < table.rows.length; r++) {
        const ry = y + headerHeight + r * rowHeight;
        ctx.beginPath();
        ctx.moveTo(x, ry + 0.5);
        ctx.lineTo(x + tableW, ry + 0.5);
        ctx.stroke();
    }

    ctx.restore();
    return y + tableH;
}
