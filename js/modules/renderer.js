import { getUIFont, hexToRGBA, lightenColor } from "./utils.js";
import { buildTokenList, wrapChars, parseTextBlocks, drawTable } from "./markdown.js";
import { loadImage } from "./constants.js";

function tokFontSize(tok, fontSize) {
    return tok.isHeading ? Math.round(fontSize * (1 + (6 - tok.headingLevel) * 0.15 + 0.1)) : fontSize;
}

function tokFont(tok, fontSize, fontWeight, uiFont) {
    const fs = tokFontSize(tok, fontSize);
    const fw = tok.bold ? 'bold' : (fontWeight && fontWeight !== 'normal' ? fontWeight : 'normal');
    const fi = tok.italic ? 'italic ' : '';
    return `${fi}${fw} ${fs}px ${uiFont}`;
}

function getLineH(row, fontSize, lineHeight) {
    let maxFs = fontSize;
    for (const tok of row) { const fs = tokFontSize(tok, fontSize); if (fs > maxFs) maxFs = fs; }
    return maxFs * (lineHeight || 1.4);
}

export function drawNodeText(ctx, node) {
    const p = node.properties;
    node.linkAreas = [];
    const text = p.text.replace(/\\n/g,"\n").replace(/\r\n/g,"\n").replace(/\r/g,"\n");
    const fontSize = p.fontSize || 24;
    const uiFont   = getUIFont();
    ctx.font = `${fontSize}px ${uiFont}`;
    const blocks  = parseTextBlocks(text);
    const maxW    = node.size[0] - 2 * p.padding;
    const lineH   = fontSize * (p.lineHeight || 1.4);
    ctx.textBaseline = "top";
    let curY = p.padding;

    for (const block of blocks) {
        if (block.type === 'table') {
            curY += lineH * 0.3;
            curY = drawTable(ctx, block, p.padding, curY, maxW, fontSize, uiFont, p.fontColor);
            curY += lineH * 0.3;
            continue;
        }
        const tokens = buildTokenList(block.text);
        const lines  = wrapChars(ctx, tokens, maxW, fontSize, uiFont);
        for (let li = 0; li < lines.length; li++) {
            const row = lines[li];
            if (!row.length) { curY += lineH; continue; }
            const rh  = getLineH(row, fontSize, p.lineHeight);
            for (const tok of row) {
                if (tok._gk === undefined) {
                    const fs = tokFontSize(tok, fontSize);
                    const fw = tok.bold ? 'bold' : (p.fontWeight && p.fontWeight !== 'normal' ? p.fontWeight : 'normal');
                    const fi = tok.italic ? 'italic ' : '';
                    const font = `${fi}${fw} ${fs}px ${uiFont}`;
                    tok._gk = font + '|' + (tok.link ? tok.url : '') + '|' + tok.strike + '|' + tok.code
                             + '|' + tok.isHr + '|' + tok.isQuote + '|' + tok.quoteLevel
                             + '|' + tok.isCodeBlock + '|' + tok.isOrderedList + '|' + tok.isListMarker
                             + '|' + tok.isTaskList + '|' + tok.isChecked + '|' + (tok.nestLevel||0) + '|' + tok.image + '|' + tok.mark + '|' + tok.sup + '|' + tok.sub + '|' + tok.underline;
                }
            }
            const groups = [];
            let gi = 0;
            while (gi < row.length) {
                const key = row[gi]._gk;
                let gj = gi + 1;
                while (gj < row.length && row[gj]._gk === key) gj++;
                groups.push({ tok: row[gi], text: row.slice(gi, gj).map(c => c.ch).join(''), font: tokFont(row[gi], fontSize, p.fontWeight, uiFont) });
                gi = gj;
            }
            let rowImgH = 0;
            let rowW = 0;
            for (const g of groups) { ctx.font = g.font; rowW += ctx.measureText(g.text).width; }
            let quoteBarDrawn = false;
            let x = p.textAlign === "left"  ? p.padding
                  : p.textAlign === "right" ? node.size[0] - p.padding - rowW
                  : (node.size[0] - rowW) / 2;
            for (const g of groups) {
                ctx.font = g.font;
                const gw  = ctx.measureText(g.text).width;
                const tok = g.tok;
                const gfs = tokFontSize(tok, fontSize);
                if (tok.isHr) {
                    ctx.save();
                    ctx.strokeStyle = hexToRGBA(p.fontColor, 0.35);
                    ctx.lineWidth = 1;
                    const hrY = curY + rh * 0.5;
                    ctx.beginPath(); ctx.moveTo(p.padding, hrY); ctx.lineTo(node.size[0] - p.padding, hrY);
                    ctx.stroke(); ctx.restore();
                    continue;
                }
                if (tok.isQuote && !quoteBarDrawn) {
                    quoteBarDrawn = true;
                    const barW   = 3;
                    const indent = (tok.quoteLevel - 1) * (barW + 8);
                    const textIndent = tok.quoteLevel * (barW + 8);
                    const barX = p.padding + indent;
                    ctx.save();
                    ctx.fillStyle = hexToRGBA(p.fontColor, 0.4);
                    ctx.fillRect(barX, curY, barW, rh);
                    ctx.restore();
                    x = p.padding + textIndent + barW + 6;
                }
                if ((tok.isList || tok.isOrderedList) && tok.isListMarker && (tok.nestLevel || 0) > 0 && x === p.padding) {
                    x += (tok.nestLevel || 0) * gfs * 1.2;
                }
                if (tok.isCodeBlock) {
                    const codeFont = `${gfs}px "Consolas","Courier New",monospace`;
                    ctx.font = codeFont;
                    const cw2 = ctx.measureText(g.text).width;
                    ctx.fillStyle = "rgba(0,0,0,0.30)";
                    ctx.fillRect(p.padding, curY - 1, node.size[0] - 2 * p.padding, gfs + 4);
                    ctx.fillStyle = "#b5e0c8";
                    ctx.fillText(g.text, x, curY);
                    x += cw2; continue;
                }
                if (tok.image) {
                    const imgEntry = loadImage(tok.url);
                    const availableW = node.size[0] - 2 * p.padding;
                    const availableH = node.size[1] - curY - p.padding;
                    if (imgEntry.loaded && imgEntry.img) {
                        const imgW = imgEntry.img.width;
                        const imgH = imgEntry.img.height;
                        let drawW, drawH;
                        const specW = tok.imgWidth;
                        const specH = tok.imgHeight;
                        if (specW != null || specH != null) {
                            const userW = specW != null
                                ? (typeof specW === 'string' && specW.endsWith('%')
                                    ? availableW * parseFloat(specW) / 100
                                    : parseFloat(specW))
                                : null;
                            const userH = specH != null ? specH : null;
                            if (userW && userH) {
                                drawW = Math.min(userW, availableW);
                                drawH = Math.min(userH, availableH);
                            } else if (userW) {
                                drawW = Math.min(userW, availableW);
                                drawH = Math.min(imgH * (drawW / imgW), availableH);
                            } else {
                                drawH = Math.min(userH, availableH);
                                drawW = Math.min(imgW * (drawH / imgH), availableW);
                            }
                        } else {
                            const scale = Math.min(availableW / imgW, availableH / imgH, 1);
                            drawW = imgW * scale;
                            drawH = imgH * scale;
                        }
                        let drawX = p.textAlign === "left" ? p.padding
                                  : p.textAlign === "right" ? node.size[0] - p.padding - drawW
                                  : (node.size[0] - drawW) / 2;
                        ctx.drawImage(imgEntry.img, drawX, curY, drawW, drawH);
                        node.linkAreas.push({ x: drawX, y: curY, width: drawW, height: drawH, url: tok.url });
                        rowImgH = Math.max(rowImgH, drawH + 4);
                        x += drawW;
                        continue;
                    } else if (imgEntry.error) {
                        ctx.fillStyle = "#9f7aea";
                        ctx.fillText(g.text, x, curY);
                        ctx.beginPath(); ctx.moveTo(x, curY + gfs + 1); ctx.lineTo(x + gw, curY + gfs + 1);
                        ctx.strokeStyle = "#9f7aea"; ctx.lineWidth = 1; ctx.stroke();
                        x += gw; continue;
                    } else {
                        ctx.fillStyle = "#9f7aea";
                        ctx.fillText(g.text, x, curY);
                        x += gw; continue;
                    }
                } else if (tok.link) {
                    node.linkAreas.push({ x, y: curY, width: gw, height: rh, url: tok.url });
                    ctx.fillStyle = "#4a9eff";
                    ctx.fillText(g.text, x, curY);
                    ctx.beginPath(); ctx.moveTo(x, curY + gfs + 1); ctx.lineTo(x + gw, curY + gfs + 1);
                    ctx.strokeStyle = "#4a9eff"; ctx.lineWidth = 1; ctx.stroke();
                    x += gw; continue;
                } else if (tok.isTaskList && tok.isListMarker) {
                    const boxSize = Math.round(gfs * 0.75);
                    const boxX = x;
                    const boxY = curY + (rh - boxSize) / 2;
                    ctx.save();
                    ctx.strokeStyle = hexToRGBA(p.fontColor, 0.7);
                    ctx.lineWidth = Math.max(1, boxSize * 0.1);
                    ctx.beginPath();
                    ctx.roundRect(boxX, boxY, boxSize, boxSize, boxSize * 0.2);
                    ctx.stroke();
                    if (tok.isChecked) {
                        ctx.fillStyle = "#4ade80";
                        ctx.beginPath();
                        ctx.roundRect(boxX, boxY, boxSize, boxSize, boxSize * 0.2);
                        ctx.fill();
                        ctx.strokeStyle = "#fff";
                        ctx.lineWidth = Math.max(1.5, boxSize * 0.12);
                        ctx.lineCap = "round";
                        ctx.lineJoin = "round";
                        ctx.beginPath();
                        ctx.moveTo(boxX + boxSize * 0.2, boxY + boxSize * 0.5);
                        ctx.lineTo(boxX + boxSize * 0.42, boxY + boxSize * 0.72);
                        ctx.lineTo(boxX + boxSize * 0.8, boxY + boxSize * 0.28);
                        ctx.stroke();
                    }
                    ctx.restore();
                    x += boxSize + gfs * 0.3; continue;
                } else if (tok.code) {
                    const codeFont = `${gfs}px "Consolas","Courier New",monospace`;
                    ctx.font = codeFont;
                    const cw = ctx.measureText(g.text).width;
                    const pad2 = 3;
                    ctx.fillStyle = "rgba(0,0,0,0.25)";
                    ctx.fillRect(x - pad2, curY - 1, cw + pad2*2, gfs + 4);
                    ctx.fillStyle = "#e8c86a";
                    ctx.fillText(g.text, x, curY);
                    x += cw; continue;
                } else if (tok.underline) {
                    ctx.fillStyle = p.fontColor;
                    ctx.fillText(g.text, x, curY);
                    ctx.beginPath();
                    ctx.moveTo(x, curY + gfs + 1);
                    ctx.lineTo(x + gw, curY + gfs + 1);
                    ctx.strokeStyle = p.fontColor;
                    ctx.lineWidth = Math.max(1, gfs * 0.06);
                    ctx.stroke();
                    x += gw; continue;
                } else if (tok.mark) {
                    const pad2 = 2;
                    ctx.fillStyle = 'rgba(255, 220, 0, 0.35)';
                    ctx.fillRect(x - pad2, curY, gw + pad2 * 2, gfs * 1.15);
                    ctx.fillStyle = '#ffe066';
                    ctx.fillText(g.text, x, curY);
                    x += gw; continue;
                } else if (tok.sup) {
                    const supFs = Math.round(gfs * 0.65);
                    ctx.font = `${supFs}px ${uiFont}`;
                    const supW = ctx.measureText(g.text).width;
                    ctx.fillStyle = p.fontColor;
                    ctx.fillText(g.text, x, curY);
                    x += supW; continue;
                } else if (tok.sub) {
                    const subFs = Math.round(gfs * 0.65);
                    ctx.font = `${subFs}px ${uiFont}`;
                    const subW = ctx.measureText(g.text).width;
                    ctx.fillStyle = p.fontColor;
                    ctx.fillText(g.text, x, curY + gfs * 0.35);
                    x += subW; continue;
                } else {
                    const isHeadingTok = tok.isHeading;
                    ctx.fillStyle = isHeadingTok ? lightenColor(p.fontColor, 0.25) : p.fontColor;
                    ctx.fillText(g.text, x, curY);
                    if (tok.strike) {
                        ctx.beginPath();
                        ctx.moveTo(x, curY + gfs * 0.55);
                        ctx.lineTo(x + gw, curY + gfs * 0.55);
                        ctx.strokeStyle = isHeadingTok ? lightenColor(p.fontColor, 0.25) : p.fontColor;
                        ctx.lineWidth = Math.max(1, gfs * 0.06);
                        ctx.stroke();
                    }
                }
                x += gw;
            }
            curY += Math.max(rh, rowImgH);
        }
    }
}

export function drawResizeHandle(ctx, node) {
    if (!node.resizable || !node.selected) return;
    const w = node.size[0], h = node.size[1], r = node.properties?.borderRadius || 0;
    const grabSize = 20 + Math.max(0, r - 20) * 0.4;
    const gw = Math.min(grabSize, w * 0.5), gh = Math.min(grabSize, h * 0.5);
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, r);
    ctx.stroke();
    ctx.setLineDash([]);

    const triSize = Math.min(14, gw, gh);
    const bx = w - triSize - 2, by = h - triSize - 2;
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.moveTo(bx + triSize, by);
    ctx.lineTo(bx + triSize, by + triSize);
    ctx.lineTo(bx, by + triSize);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
