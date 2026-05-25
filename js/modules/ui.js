import { getUIFont, resetFontCache, hexToRGBA, openURL } from "./utils.js";
import { hasVueDomNode, getNodeViewportRect, vueSels, applyNodeStyle, ensureSliderCSS } from "./dom.js";
import { NODE_TYPE, DOM_PREFIX, PANEL_WIDTH, PANEL_OFFSET, SWATCH_SIZE, DEFAULT_PROPS,
         BUILTIN_PRESETS, PRESET_KEY, THEME, THEME_LIGHT, isDarkTheme, toggleTheme,
         loadCustomPresets, saveCustomPresets } from "./constants.js";

// ──────────── Text Editor ────────────

export function createTextEditor(node) {
    if (node.editTextarea) removeTextEditor(node);
    resetFontCache();
    const p  = node.properties;
    const vr = getNodeViewportRect(node);
    if (!vr) return;
    const sc = vr.scale;
    const ta = document.createElement("textarea");
    ta.value = p.text; ta.spellcheck = false;
    ta.dataset.xjjEdit = node.id;
    ta.style.cssText =
        `position:fixed;left:${vr.left + p.padding * sc}px;top:${vr.top + 8 * sc}px;` +
        `width:${(node.size[0] - 2 * p.padding) * sc}px;height:${(node.size[1] - 16) * sc}px;` +
        `border:none;outline:none;resize:none;padding:4px;box-sizing:border-box;` +
        `z-index:100000;text-align:${p.textAlign};background:transparent;` +
        `overflow:auto;word-break:break-word;`;
    node.editTextarea = ta;
    syncTextareaStyle(node);
    document.body.appendChild(ta);
    requestAnimationFrame(() => { ta.focus(); ta.select(); });
    const saveClose = () => {
        if (!node.editTextarea) return;
        p.text = ta.value;
        node._manualHeight = null;
        const newSize = node.computeSize();
        if (newSize[1] !== node.size[1]) {
            node.setSize([node.size[0], newSize[1]]);
        }
        removeTextEditor(node);
        node.setDirtyCanvas?.(true, true);
        window.app?.graph?.setDirtyCanvas(true);
    };
    node._posTimer = setInterval(() => {
        if (!node.editTextarea) return;
        const nr = getNodeViewportRect(node); if (!nr) return;
        const s = nr.scale;
        ta.style.left   = nr.left + p.padding * s + "px";
        ta.style.top    = nr.top  + 8 * s + "px";
        ta.style.width  = (node.size[0] - 2 * p.padding) * s + "px";
        ta.style.height = (node.size[1] - 16) * s + "px";
        syncTextareaStyle(node);
    }, 16);
    ta.addEventListener("keydown", e => {
        if (e.key === "Escape") { removeTextEditor(node); }
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { saveClose(); }
        e.stopPropagation();
    });
    node._docClickHandler = e => {
        if (!node.isEditing || !node.editTextarea) return;
        if (ta.contains(e.target)) return;
        if (document.getElementById(`${DOM_PREFIX}-panel`)?.contains(e.target)) return;
        saveClose();
    };
    setTimeout(() => {
        if (node.isEditing) document.addEventListener("click", node._docClickHandler, true);
    }, 200);
    ta.addEventListener("blur", () => {
        setTimeout(() => {
            if (!node.isEditing || document.activeElement === ta) return;
            if (document.getElementById(`${DOM_PREFIX}-panel`)?.contains(document.activeElement)) return;
            saveClose();
        }, 150);
    });
    node.isEditing = true;
}

export function syncTextareaStyle(node) {
    if (!node.editTextarea) return;
    const vr = getNodeViewportRect(node);
    const s  = vr?.scale ?? 1;
    const p  = node.properties;
    Object.assign(node.editTextarea.style, {
        fontSize:        p.fontSize * s + "px",
        fontFamily:      getUIFont(),
        fontWeight:      p.fontWeight || "normal",
        color:           p.fontColor,
        backgroundColor: hasVueDomNode(node) ? "transparent" : hexToRGBA(p.backgroundColor, p.backgroundAlpha),
        textAlign:       p.textAlign,
        lineHeight:      String(p.lineHeight),
    });
}

export function removeTextEditor(node) {
    if (node._posTimer)        { clearInterval(node._posTimer); node._posTimer = null; }
    if (node._docClickHandler) { document.removeEventListener("click", node._docClickHandler, true); node._docClickHandler = null; }
    if (node.editTextarea)     { node.editTextarea.remove(); node.editTextarea = null; }
    node.isEditing = false;
}

// ──────────── Vue DOM event binding ────────────

export function attachVueDblClick(node) {
    if (node._vueDblClickBound) return;
    const handler = (e) => {
        if (node._removed) return;
        if (document.getElementById(`${DOM_PREFIX}-panel`)?.contains(e.target)) return;
        node._dblClickHandled = true;
        setTimeout(() => { node._dblClickHandled = false; }, 50);
        e.stopPropagation(); e.preventDefault();
        if (!node.isEditing) createTextEditor(node);
        openStylePanel(node);
    };
    const tryBind = () => {
        if (node._removed) return true;
        for (const sel of vueSels(node.id)) {
            const el = document.querySelector(sel);
            if (el) { el.addEventListener("dblclick", handler, true); node._vueDblClickBound = { el, handler }; return true; }
        }
        return false;
    };
    if (!tryBind()) {
        let tries = 0;
        node._dblClickBindTimer = setInterval(() => {
            if (tryBind() || ++tries > 20) {
                clearInterval(node._dblClickBindTimer);
                node._dblClickBindTimer = null;
            }
        }, 100);
    }
}

export function detachVueDblClick(node) {
    if (node._dblClickBindTimer) { clearInterval(node._dblClickBindTimer); node._dblClickBindTimer = null; }
    if (!node._vueDblClickBound) return;
    node._vueDblClickBound.el.removeEventListener("dblclick", node._vueDblClickBound.handler, true);
    node._vueDblClickBound = null;
}

export function attachVueLinkClick(node) {
    if (node._vueLinkClickBound) return;
    const handler = (e) => {
        if (node._removed || node.isEditing || !node.linkAreas?.length) return;
        const cv = LGraphCanvas.active_canvas || window.app?.canvas;
        let lx, ly;
        if (typeof cv.convertEventToCanvasOffset === 'function') {
            const cp = cv.convertEventToCanvasOffset(e);
            if (cp) { lx = cp[0] - node.pos[0]; ly = cp[1] - node.pos[1]; }
        }
        if (lx === undefined || ly === undefined) {
            const vr = getNodeViewportRect(node);
            if (!vr) return;
            lx = (e.clientX - vr.left) / vr.scale;
            ly = (e.clientY - vr.top)  / vr.scale;
        }
        for (const a of node.linkAreas) {
            if (lx >= a.x && lx <= a.x+a.width && ly >= a.y && ly <= a.y+a.height) {
                openURL(a.url);
                e.preventDefault();
                e.stopPropagation();
                return;
            }
        }
    };
    const tryBind = () => {
        if (node._removed) return true;
        for (const sel of vueSels(node.id)) {
            const el = document.querySelector(sel);
            if (el) {
                el.addEventListener("mousedown", handler, true);
                node._vueLinkClickBound = { el, handler };
                return true;
            }
        }
        return false;
    };
    if (!tryBind()) {
        let tries = 0;
        node._linkClickBindTimer = setInterval(() => {
            if (tryBind() || ++tries > 20) {
                clearInterval(node._linkClickBindTimer);
                node._linkClickBindTimer = null;
            }
        }, 100);
    }
}

export function detachVueLinkClick(node) {
    if (node._linkClickBindTimer) { clearInterval(node._linkClickBindTimer); node._linkClickBindTimer = null; }
    if (!node._vueLinkClickBound) return;
    node._vueLinkClickBound.el.removeEventListener("mousedown", node._vueLinkClickBound.handler, true);
    node._vueLinkClickBound = null;
}

// ──────────── Style Panel ────────────

export function positionPanel(node) {
    const panel = node._stylePanel; if (!panel) return;
    const cv = LGraphCanvas.active_canvas || window.app?.canvas;
    if (!cv?.canvas) return;
    const cr  = cv.canvas.getBoundingClientRect();
    const sc  = cv.ds?.scale  ?? 1;
    const off = cv.ds?.offset ?? [0, 0];
    const nx  = cr.left + (node.pos[0] + off[0]) * sc;
    const ny  = cr.top  + (node.pos[1] + off[1]) * sc;
    const nw  = node.size[0] * sc;
    const vw  = window.innerWidth, vh = window.innerHeight;
    const ph  = panel.getBoundingClientRect().height || 420;
    const rx  = nx + nw + PANEL_OFFSET;
    panel.style.left = (rx + PANEL_WIDTH + 8 <= vw)
        ? rx + "px"
        : (nx - PANEL_WIDTH - PANEL_OFFSET >= 8) ? (nx - PANEL_WIDTH - PANEL_OFFSET) + "px"
        : Math.max(8, vw - PANEL_WIDTH - 8) + "px";
    panel.style.top       = Math.max(8, Math.min(ny, vh - ph - 8)) + "px";
    panel.style.maxHeight = Math.max(200, vh - 16) + "px";
}

export function openStylePanel(node) {
    const old = document.getElementById(`${DOM_PREFIX}-panel`);
    if (old) { if (old._raf) cancelAnimationFrame(old._raf); old.remove(); }
    ensureSliderCSS();
    const p = node.properties;
    const isDark = isDarkTheme();
    const T = isDark ? THEME : THEME_LIGHT;
    const swatchHTML = (id, val) =>
        `<label id="${id}-sw" style="width:${SWATCH_SIZE}px;height:${SWATCH_SIZE}px;border-radius:50%;` +
        `cursor:pointer;flex-shrink:0;border:2px solid ${T.borderNormal};position:relative;display:inline-flex;background:${val};">` +
        `<input type="color" id="${id}" value="${val}" style="position:absolute;opacity:0;width:100%;height:100%;cursor:pointer;border:none;padding:0;"></label>`;
    const SP = { row: 'margin-bottom:14px;', sect: 'margin-bottom:12px;', labelW: 'min-width:44px;' };
    const setSliderFill = (el) => {
        const min = parseFloat(el.min), max = parseFloat(el.max), val = parseFloat(el.value);
        const pct = ((val - min) / (max - min) * 100).toFixed(1);
        el.style.background = `linear-gradient(to right,${T.activeBorder} 0%,${T.activeBorder} ${pct}%,${T.sliderBg} ${pct}%,${T.sliderBg} 100%)`;
    };
    const sliderRow = (label, id, min, max, step, val, unit, last) =>
        `<div style="display:flex;align-items:center;gap:12px;${last ? '' : SP.row}">` +
        `<span style="color:${T.textSecondary};font-size:13px;${SP.labelW}flex-shrink:0;">${label}</span>` +
        `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}" ` +
        `style="flex:1;height:6px;border-radius:3px;outline:none;-webkit-appearance:none;cursor:pointer;">` +
        `<span id="${id}-v" style="color:${T.textAccent};font-size:13px;width:38px;text-align:right;flex-shrink:0;font-weight:500;">${val}${unit}</span></div>`;
    const panel = document.createElement("div");
    panel.id = `${DOM_PREFIX}-panel`;
    panel.style.cssText =
        `position:fixed;width:${PANEL_WIDTH}px;min-height:200px;background:${T.panelBg};` +
        `border:1px solid ${T.panelBorder};border-radius:12px;padding:0;z-index:99999;` +
        `color:${T.textPrimary};font-family:"PingFang SC","Microsoft YaHei",Arial,sans-serif;font-size:12px;` +
        `box-shadow:${T.panelShadow};display:flex;flex-direction:column;user-select:none;`;
    const activePresetName = (() => {
        for (const [n, pr] of Object.entries(BUILTIN_PRESETS)) {
            const pc = isDark ? pr.dark : pr.light;
            if (Object.keys(pc).every(k => pc[k] === p[k])) return n;
        }
        return null;
    })();
    panel.innerHTML = `
<div style="padding:14px 14px 16px;overflow-y:auto;flex:1;box-sizing:border-box;">
  <div style="${SP.sect}">
    <div style="display:flex;gap:8px;margin-bottom:14px;">
      <button id="xjj-pin" class="${node.flags?.pinned?'xjj-active':''}" style="flex:1;height:32px;padding:0;cursor:pointer;border-radius:6px;font-size:12px;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;background:${node.flags?.pinned?T.saveBg:T.controlBg};border:1px solid ${node.flags?.pinned?T.activeBorder:T.borderNormal};color:${node.flags?.pinned?T.textActive:T.textSecondary};">
        ${node.flags?.pinned?'取消固定':'固定节点'} <span>${node.flags?.pinned?'📌':'📍'}</span>
      </button>
      <button id="xjj-github" style="flex:1;height:32px;padding:0;cursor:pointer;border-radius:6px;font-size:12px;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:4px;background:${T.controlBg};border:1px solid ${T.borderNormal};color:${T.textSecondary};">Github ⭐</button>
      <button id="xjj-theme" style="flex:1;height:32px;padding:0;cursor:pointer;border-radius:6px;font-size:12px;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:4px;background:${T.controlBg};border:1px solid ${T.borderNormal};color:${T.textSecondary};">${isDark?'浅色主题 ⚪':'深色主题 ⚫'}</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:14px;">
      ${Object.entries(BUILTIN_PRESETS).map(([name, pr]) => {
        const pc = isDark ? pr.dark : pr.light;
        const on = name === activePresetName;
        return `<button class="xjj-preset${on?' xjj-active':''}" data-p="${name}" style="height:34px;padding:0 6px;display:flex;align-items:center;gap:5px;${on ? `background:${T.saveBg};border:1px solid ${T.activeBorder};color:${T.textActive};font-weight:bold` : `background:${T.controlBg};border:1px solid ${T.borderNormal};color:${T.textPrimary}`};cursor:pointer;border-radius:6px;font-size:11px;font-family:inherit;overflow:hidden;">
          <span style="width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${pc.backgroundAlpha === 0 ? '#ffffff' : pc.backgroundColor};border:1px solid ${pc.backgroundAlpha === 0 ? '#000000' : (pc.borderEnabled && pc.borderWidth > 0 ? pc.borderColor : 'transparent')};"></span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</span>
        </button>`;
      }).join('\n      ')}
    </div>
    <div style="display:flex;gap:8px;margin-bottom:8px;">
      <input id="xjj-pname" type="text" placeholder="命名并保存当前样式…" style="flex:1;min-width:0;background:${T.inputBg};color:${T.textPrimary};border:1px solid ${T.borderNormal};border-radius:6px;font-size:12px;padding:0 10px;font-family:inherit;height:32px;box-sizing:border-box;">
      <button id="xjj-psave" style="height:32px;padding:0 14px;background:${T.saveBg};border:1px solid ${T.saveBorder};color:#fff;cursor:pointer;border-radius:6px;font-size:12px;font-family:inherit;flex-shrink:0;font-weight:500;">保存</button>
    </div>
    <div id="xjj-custom" style="display:flex;flex-wrap:wrap;gap:6px;min-height:4px;"></div>
  </div>
  <div style="display:flex;align-items:center;gap:12px;${SP.row}">
    <span style="color:${T.textSecondary};font-size:13px;${SP.labelW}flex-shrink:0;">对齐</span>
    <div style="display:flex;gap:6px;flex:1;">
      <button class="xjj-align ${p.textAlign==='left'?'xjj-active':''}" data-a="left"   data-lbl="左对齐"   data-ico="←" style="flex:1;height:34px;padding:0;cursor:pointer;border-radius:6px;font-size:13px;background:${p.textAlign==='left'?T.saveBg:T.controlBg};border:1px solid ${p.textAlign==='left'?T.activeBorder:T.borderNormal};color:${p.textAlign==='left'?T.textActive:T.textSecondary};font-weight:${p.textAlign==='left'?'bold':'normal'};">${p.textAlign==='left'?'左对齐':'<span style="font-size:18px;">←</span>'}</button>
      <button class="xjj-align ${p.textAlign==='center'?'xjj-active':''}" data-a="center" data-lbl="居中对齐" data-ico="↔" style="flex:1;height:34px;padding:0;cursor:pointer;border-radius:6px;font-size:13px;background:${p.textAlign==='center'?T.saveBg:T.controlBg};border:1px solid ${p.textAlign==='center'?T.activeBorder:T.borderNormal};color:${p.textAlign==='center'?T.textActive:T.textSecondary};font-weight:${p.textAlign==='center'?'bold':'normal'};">${p.textAlign==='center'?'居中对齐':'<span style="font-size:18px;">↔</span>'}</button>
      <button class="xjj-align ${p.textAlign==='right'?'xjj-active':''}" data-a="right"  data-lbl="右对齐"   data-ico="→" style="flex:1;height:34px;padding:0;cursor:pointer;border-radius:6px;font-size:13px;background:${p.textAlign==='right'?T.saveBg:T.controlBg};border:1px solid ${p.textAlign==='right'?T.activeBorder:T.borderNormal};color:${p.textAlign==='right'?T.textActive:T.textSecondary};font-weight:${p.textAlign==='right'?'bold':'normal'};">${p.textAlign==='right'?'右对齐':'<span style="font-size:18px;">→</span>'}</button>
    </div>
  </div>
  <div style="display:flex;align-items:center;gap:10px;${SP.row}flex-wrap:wrap;">
    <span style="color:${T.textSecondary};font-size:13px;${SP.labelW}flex-shrink:0;">背景</span>
    ${swatchHTML('xjj-bgc', p.backgroundColor)}
    <span style="color:${T.textSecondary};font-size:13px;flex-shrink:0;margin-left:4px;">文字</span>
    ${swatchHTML('xjj-fgc', p.fontColor)}
    <span style="color:${T.textSecondary};font-size:13px;flex-shrink:0;margin-left:4px;">字重</span>
    <div style="display:flex;gap:5px;">
      <button class="xjj-fw ${p.fontWeight==='lighter'?'xjj-active':''}" data-w="lighter" style="width:34px;height:34px;padding:0;cursor:pointer;border-radius:6px;font-size:14px;background:${p.fontWeight==='lighter'?T.saveBg:T.controlBg};border:1px solid ${p.fontWeight==='lighter'?T.activeBorder:T.borderNormal};color:${p.fontWeight==='lighter'?T.textActive:T.textSecondary};">细</button>
      <button class="xjj-fw ${p.fontWeight==='normal'?'xjj-active':''}" data-w="normal"  style="width:34px;height:34px;padding:0;cursor:pointer;border-radius:6px;font-size:14px;background:${p.fontWeight==='normal'?T.saveBg:T.controlBg};border:1px solid ${p.fontWeight==='normal'?T.activeBorder:T.borderNormal};color:${p.fontWeight==='normal'?T.textActive:T.textSecondary};">中</button>
      <button class="xjj-fw ${p.fontWeight==='bold'?'xjj-active':''}" data-w="bold"    style="width:34px;height:34px;padding:0;cursor:pointer;border-radius:6px;font-size:14px;background:${p.fontWeight==='bold'?T.saveBg:T.controlBg};border:1px solid ${p.fontWeight==='bold'?T.activeBorder:T.borderNormal};color:${p.fontWeight==='bold'?T.textActive:T.textSecondary};">粗</button>
    </div>
  </div>
  ${sliderRow('大小','xjj-fs', 8,  200, 1,   p.fontSize,        'px')}
  ${sliderRow('行距','xjj-lh', 0.8,3.0, 0.1, p.lineHeight,      '')}
  ${sliderRow('透明','xjj-ba', 0,  1,   0.05,p.backgroundAlpha, '%').replace(p.backgroundAlpha+'%', Math.round(p.backgroundAlpha*100)+'%')}
  <div style="display:flex;align-items:center;gap:10px;${SP.row}">
    <span style="color:${T.textSecondary};font-size:13px;${SP.labelW}flex-shrink:0;">边框</span>
    ${swatchHTML('xjj-bdc', p.borderColor)}
    <input type="range" id="xjj-bw" min="0" max="10" step="1" value="${p.borderWidth}" style="flex:1;min-width:40px;height:6px;border-radius:3px;outline:none;-webkit-appearance:none;cursor:pointer;">
    <span id="xjj-bw-v" style="color:${T.textAccent};font-size:13px;width:38px;text-align:right;flex-shrink:0;font-weight:500;">${p.borderWidth}px</span>
  </div>
  <div style="display:flex;align-items:center;gap:10px;${SP.row}">
    <span style="color:${T.textSecondary};font-size:13px;${SP.labelW}flex-shrink:0;">阴影</span>
    <input type="range" id="xjj-sb" min="0" max="60" step="1" value="${p.shadowBlur}" style="flex:1;height:6px;border-radius:3px;outline:none;-webkit-appearance:none;cursor:pointer;">
    <span id="xjj-sb-v" style="color:${T.textAccent};font-size:13px;width:38px;text-align:right;flex-shrink:0;font-weight:500;">${p.shadowBlur}</span>
  </div>
  ${sliderRow('圆角','xjj-br', 0,  300, 1, p.borderRadius, 'px')}
  ${sliderRow('内边距','xjj-pd', 0, 60,  1, p.padding,      'px', true)}
</div>
<div style="border-top:1px solid ${T.borderMuted};"></div>
<div style="padding:8px 16px 12px;text-align:center;flex-shrink:0;">
  <span style="color:${T.textSecondary};font-size:12px;letter-spacing:0.5px;">COPYRIGHT © 2026 WOS AI STUDIO | 穿山阅海</span>
</div>`;
    document.body.appendChild(panel);
    node._stylePanel = panel;
    positionPanel(node);
    let lastPos = null;
    const tick = () => {
        if (!panel.isConnected || node._stylePanel !== panel) return;
        const cv = LGraphCanvas.active_canvas || window.app?.canvas;
        const needUpdate = cv?.dragging_canvas || cv?.ds?.offset !== lastPos;
        if (needUpdate || !lastPos) {
            lastPos = cv?.ds?.offset ? [...cv.ds.offset] : null;
            positionPanel(node);
        }
        panel._raf = requestAnimationFrame(tick);
    };
    panel._raf = requestAnimationFrame(tick);
    const btnBase  = (bg, bd, co, fw) => ({ background:bg, border:`1px solid ${bd}`, color:co, fontWeight:fw||'normal' });
    const btnNorm  = () => btnBase(T.controlBg,  T.borderNormal,  T.textSecondary);
    const btnActive= () => btnBase(T.saveBg,     T.activeBorder,  T.textActive, 'bold');
    const btnHover = () => btnBase(T.activeHoverBg, T.activeBorder, T.textHover, 'bold');
    function applyBtnHover(el) {
        el.addEventListener('mouseenter', () => Object.assign(el.style, btnHover()));
        el.addEventListener('mouseleave', () => {
            const on = el.classList.contains('xjj-active');
            Object.assign(el.style, on ? btnActive() : btnNorm());
        });
    }
    function refreshPanel() {
        panel.querySelectorAll(".xjj-align").forEach(b => {
            const on = b.dataset.a === p.textAlign;
            b.className = `xjj-align${on?' xjj-active':''}`;
            Object.assign(b.style, { flex:'1', height:'34px', padding:'0', cursor:'pointer', borderRadius:'6px', fontSize:'13px', fontFamily:'inherit', ...(on ? btnActive() : btnNorm()) });
            b.innerHTML = on ? b.dataset.lbl : `<span style="font-size:18px;">${b.dataset.ico}</span>`;
        });
        panel.querySelectorAll(".xjj-fw").forEach(b => {
            const on = b.dataset.w === p.fontWeight;
            b.className = `xjj-fw${on?' xjj-active':''}`;
            Object.assign(b.style, { width:'34px', height:'34px', padding:'0', cursor:'pointer', borderRadius:'6px', fontSize:'14px', fontFamily:'inherit', ...(on ? btnActive() : btnNorm()) });
        });
        const set = (id, val) => { const el = panel.querySelector(`#${id}`); if (el) el.value = val; };
        const txt = (id, val) => { const el = panel.querySelector(`#${id}`); if (el) el.textContent = val; };
        const sw  = (id, val) => { const el = panel.querySelector(`#${id}-sw`); if (el) el.style.background = val; };
        set('xjj-bgc',p.backgroundColor); sw('xjj-bgc',p.backgroundColor);
        set('xjj-fgc',p.fontColor);       sw('xjj-fgc',p.fontColor);
        set('xjj-bdc',p.borderColor);     sw('xjj-bdc',p.borderColor);
        set('xjj-fs',p.fontSize);         txt('xjj-fs-v',p.fontSize+'px');
        set('xjj-ba',p.backgroundAlpha);  txt('xjj-ba-v',Math.round(p.backgroundAlpha*100)+'%');
        set('xjj-lh',p.lineHeight);       txt('xjj-lh-v',p.lineHeight);
        set('xjj-br',p.borderRadius);     txt('xjj-br-v',p.borderRadius+'px');
        set('xjj-pd',p.padding);          txt('xjj-pd-v',p.padding+'px');
        set('xjj-bw',p.borderWidth);      txt('xjj-bw-v',p.borderWidth+'px');
        set('xjj-sb',p.shadowBlur);       txt('xjj-sb-v',p.shadowBlur);
        panel.querySelectorAll('input[type="range"]').forEach(el => setSliderFill(el));
        const pinBtn = panel.querySelector("#xjj-pin");
        if (pinBtn) {
            const pinOn = !!node.flags?.pinned;
            pinBtn.className = pinOn ? 'xjj-active' : '';
            Object.assign(pinBtn.style, { flex:'1', height:'32px', padding:'0', cursor:'pointer', borderRadius:'6px', fontSize:'12px', fontFamily:'inherit', display:'flex', alignItems:'center', justifyContent:'center', gap:'6px', ...(pinOn ? btnActive() : btnNorm()) });
            pinBtn.innerHTML = `${pinOn?'取消固定':'固定节点'} <span>${pinOn?'📌':'📍'}</span>`;
        }
        applyNodeStyle(node, node.isEditing);
        window.app?.graph?.setDirtyCanvas(true);
    }
    function buildCustomBtns() {
        const box = panel.querySelector("#xjj-custom"); box.innerHTML = "";
        Object.keys(loadCustomPresets()).forEach(name => {
            const chip = document.createElement("div");
            chip.style.cssText = `display:inline-flex;align-items:center;background:${T.controlBg};border:1px solid ${T.borderNormal};border-radius:4px;overflow:hidden;`;
            const ab = document.createElement("button");
            ab.textContent = name;
            ab.style.cssText = `padding:0 8px;height:22px;background:transparent;border:none;color:${T.textPrimary};cursor:pointer;font-size:11px;font-family:inherit;`;
            ab.onclick = () => { const pr = loadCustomPresets()[name]; if (!pr) return; Object.assign(p, pr); if (pr.width) node.size[0] = pr.width; refreshPanel(); };
            const db = document.createElement("button");
            db.textContent = "×"; db.title = "删除";
            db.style.cssText = `padding:0 5px;height:22px;background:transparent;border:none;border-left:1px solid ${T.borderNormal};color:${T.textSecondary};cursor:pointer;font-size:12px;font-family:inherit;`;
            db.onclick = () => { const a = loadCustomPresets(); delete a[name]; saveCustomPresets(a); buildCustomBtns(); };
            chip.appendChild(ab); chip.appendChild(db); box.appendChild(chip);
        });
    }
    buildCustomBtns();
    panel.querySelectorAll(".xjj-preset").forEach(btn => {
        btn.onclick = () => {
            const pr = BUILTIN_PRESETS[btn.dataset.p]; if (!pr) return;
            const pc = isDark ? pr.dark : pr.light; Object.assign(p, pc); if (pc.width) node.size[0] = pc.width;
            panel.querySelectorAll(".xjj-preset").forEach(b => {
                b.classList.remove('xjj-active');
                Object.assign(b.style, btnNorm());
            });
            btn.classList.add('xjj-active');
            Object.assign(btn.style, btnActive());
            refreshPanel();
        };
        applyBtnHover(btn);
    });
    panel.querySelector("#xjj-psave").onclick = () => {
        const inp = panel.querySelector("#xjj-pname");
        const name = inp.value.trim();
        if (!name) { inp.style.border = `1px solid #f55`; setTimeout(() => inp.style.border = `1px solid ${T.borderNormal}`, 1000); return; }
        const all = loadCustomPresets(); const saved = { ...p }; delete saved.text;
        all[name] = saved; saveCustomPresets(all); inp.value = ""; buildCustomBtns();
        const btn = panel.querySelector("#xjj-psave");
        btn.textContent = "已保存 ✓"; btn.style.background = "#1f6038";
        setTimeout(() => { btn.textContent = "保存"; btn.style.background = T.saveBg; }, 1200);
    };
    const closePanel = () => {
        if (panel._raf) cancelAnimationFrame(panel._raf);
        panel.remove(); node._stylePanel = null;
        document.removeEventListener('click', onGlobalClick, true);
    };
    const onGlobalClick = (e) => {
        if (!panel.isConnected || node._stylePanel !== panel) return;
        if (panel.contains(e.target) || node.editTextarea?.contains(e.target)) return;
        closePanel();
    };
    setTimeout(() => {
        if (panel.isConnected && node._stylePanel === panel)
            document.addEventListener('click', onGlobalClick, true);
    }, 200);
    const pname = panel.querySelector("#xjj-pname");
    if (pname) {
        pname.addEventListener('focus', () => { pname.style.border = '1px solid #F5894F'; pname.style.outline = 'none'; });
        pname.addEventListener('blur',  () => { pname.style.border = `1px solid ${T.borderNormal}`; });
    }
    panel.querySelectorAll(".xjj-align").forEach(btn => { btn.onclick = () => { p.textAlign = btn.dataset.a; refreshPanel(); }; applyBtnHover(btn); });
    panel.querySelectorAll(".xjj-fw").forEach(btn => { btn.onclick = () => { p.fontWeight = btn.dataset.w; refreshPanel(); }; applyBtnHover(btn); });
    panel.querySelectorAll("#xjj-pin,#xjj-github,#xjj-theme").forEach(btn => applyBtnHover(btn));
    panel.querySelector("#xjj-bgc").oninput = e => { p.backgroundColor = e.target.value; panel.querySelector("#xjj-bgc-sw").style.background = e.target.value; applyNodeStyle(node, node.isEditing); window.app?.graph?.setDirtyCanvas(true); };
    panel.querySelector("#xjj-fgc").oninput = e => { p.fontColor = e.target.value; panel.querySelector("#xjj-fgc-sw").style.background = e.target.value; window.app?.graph?.setDirtyCanvas(true); };
    panel.querySelector("#xjj-bdc").oninput = e => { p.borderColor = e.target.value; p.shadowColor = e.target.value; p.borderEnabled = true; panel.querySelector("#xjj-bdc-sw").style.background = e.target.value; applyNodeStyle(node, node.isEditing); window.app?.graph?.setDirtyCanvas(true); };
    panel.querySelectorAll('input[type="range"]').forEach(el => setSliderFill(el));
    const bind = (id, key, parse, unit, extra) => {
        const el = panel.querySelector(`#${id}`), vl = panel.querySelector(`#${id}-v`);
        if (!el) return;
        el.oninput = () => {
            p[key] = parse(el.value);
            if (vl) vl.textContent = (unit === '%') ? Math.round(p[key]*100)+'%' : p[key]+unit;
            setSliderFill(el);
            if (extra) extra();
            applyNodeStyle(node, node.isEditing); window.app?.graph?.setDirtyCanvas(true);
        };
    };
    bind('xjj-fs','fontSize',       parseInt,  'px');
    bind('xjj-ba','backgroundAlpha',parseFloat,'%');
    bind('xjj-lh','lineHeight',     parseFloat,'');
    bind('xjj-br','borderRadius',   parseInt,  'px');
    bind('xjj-pd','padding',        parseInt,  'px', () => {
        node._manualHeight = null;
        const ns = node.computeSize(); if (ns[1] !== node.size[1]) node.setSize([node.size[0], ns[1]]);
    });
    bind('xjj-bw','borderWidth',    parseInt,  'px', () => { p.borderEnabled = p.borderWidth > 0; });
    bind('xjj-sb','shadowBlur',     parseInt,  '');
    const pinBtn = panel.querySelector("#xjj-pin");
    if (pinBtn) {
        pinBtn.addEventListener("click", () => {
            node.flags = node.flags || {}; node.flags.pinned = !node.flags.pinned;
            node.flags.allow_interaction = !node.flags.pinned; refreshPanel();
        });
    }
    const githubBtn = panel.querySelector("#xjj-github");
    if (githubBtn) {
        githubBtn.addEventListener("click", () => { window.open('https://github.com/xujianjian2004', '_blank'); });
    }
    const themeBtn = panel.querySelector("#xjj-theme");
    if (themeBtn) {
        themeBtn.addEventListener("click", () => {
            toggleTheme();
            if (panel._raf) cancelAnimationFrame(panel._raf);
            panel.remove();
            node._stylePanel = null;
            document.removeEventListener('click', onGlobalClick, true);
            openStylePanel(node);
        });
    }
}
