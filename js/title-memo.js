import { app } from "../../../scripts/app.js";
import { NODE_TYPE, NODE_TITLE, VERSION, DOM_PREFIX, BADGE_DELAYS, THEME,
         DEFAULT_PROPS, BUILTIN_PRESETS, _refs } from "./modules/constants.js";
import { getUIFont, resetFontCache, hexToRGBA, openURL } from "./modules/utils.js";
import { buildTokenList, wrapChars, parseTextBlocks, measureTable } from "./modules/markdown.js";
import { drawNodeText, drawResizeHandle } from "./modules/renderer.js";
import { vueSels, clearVueSelCache, hasVueDomNode, getNodeViewportRect,
         applyNodeStyle, removeNodeStyle, ensureSliderCSS } from "./modules/dom.js";
import { createTextEditor, syncTextareaStyle, removeTextEditor,
         attachVueDblClick, detachVueDblClick,
         attachVueLinkClick, detachVueLinkClick,
         positionPanel, openStylePanel } from "./modules/ui.js";

app.registerExtension({
    name: NODE_TYPE,

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_TYPE) return;

        nodeType.title_mode  = LiteGraph.NO_TITLE;
        nodeType.collapsable = false;

        const _origCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            _origCreated?.apply(this, arguments);
            this.flags               = this.flags || {};
            this.flags.allow_interaction = !this.flags.pinned;
            this.properties          = { ...DEFAULT_PROPS };
            this.resizable           = true;
            this.size                = [600, 120];
            this.color               = "#fff0";
            this.bgcolor             = "transparent";
            this.isEditing           = false;
            this.editTextarea        = null;
            this.linkAreas           = [];
            this._stylePanel         = null;
            this._posTimer           = null;
            this._docClickHandler    = null;
            this._addedTimer         = null;
            this._configureTimer     = null;
            this._dblClickBindTimer  = null;
            this._vueDomCache        = undefined;
            this._vueDomCacheTime    = 0;
            this._dblClickHandled    = false;
            this._removed            = false;
            this._manualHeight       = null;
            this._lastWidth          = this.size[0];
            this._lastHeight         = this.size[1];
            this._vueLinkClickBound  = null;
            this._linkClickBindTimer = null;
            this._domWidthSynced     = false;
            this._csKey             = undefined;
            this._csResult          = undefined;
            this._lastComputedHeight = null;
        };

        nodeType.prototype.computeSize = function () {
            const p = this.properties || DEFAULT_PROPS;
            const size = this.size || [600, 120];
            const fontSize = p.fontSize || 24;
            const lineH = fontSize * (p.lineHeight || 1.4);
            const uiFont = getUIFont();
            const MIN_WIDTH = 80;
            const text = (p.text || "").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
            const bucketedW = Math.round(size[0] / 5) * 5;
            const csKey = `${text.length}:${text.slice(0,20)}:${text.slice(-20)}:${fontSize}:${p.lineHeight}:${p.padding}:${bucketedW}`;
            if (this._csKey === csKey && this._csResult) return this._csResult;
            const cv = LGraphCanvas.active_canvas?.canvas;
            const ctx = cv ? cv.getContext("2d") : null;
            let textHeight;
            if (ctx) {
                ctx.font = `${fontSize}px ${uiFont}`;
                const maxW = size[0] - 2 * (p.padding || 12);
                const lineH2 = fontSize * (p.lineHeight || 1.4);
                const blocks2 = parseTextBlocks(text);
                let totalH = 0;
                for (const blk of blocks2) {
                    if (blk.type === 'table') {
                        const m = measureTable(ctx, blk, maxW, fontSize, uiFont);
                        totalH += lineH2 * 0.3 + m.totalHeight + lineH2 * 0.3;
                        continue;
                    }
                    const tokens = buildTokenList(blk.text);
                    const lines = wrapChars(ctx, tokens, maxW, fontSize, uiFont);
                    for (const row of lines) {
                        let maxFs = fontSize;
                        for (const tok of row) {
                            if (tok.isHeading) {
                                const fs = Math.round(fontSize * (1 + (6 - tok.headingLevel) * 0.15 + 0.1));
                                if (fs > maxFs) maxFs = fs;
                            }
                        }
                        totalH += maxFs * (p.lineHeight || 1.4);
                    }
                }
                textHeight = totalH + 2 * (p.padding || 12);
            } else {
                const lineCount = text.split("\n").length || 1;
                textHeight = (lineCount - 1) * lineH + fontSize + 2 * (p.padding || 12);
            }
            const result = [MIN_WIDTH, Math.max(60, textHeight + 8)];
            this._csKey = csKey;
            this._csResult = result;
            return result;
        };

        const _origConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            _origConfigure?.apply(this, arguments);
            this.properties = this.properties || { ...DEFAULT_PROPS };
            if (info.properties) Object.assign(this.properties, info.properties);
            if (info.pos)   this.pos   = info.pos;
            if (info.size)  this.size  = info.size;
            if (info.flags) this.flags = info.flags;
            let tries = 0;
            this._configureTimer = setInterval(() => {
                attachVueDblClick(this);
                attachVueLinkClick(this);
                applyNodeStyle(this, false);
                if (++tries >= 15 || this._removed) {
                    clearInterval(this._configureTimer);
                    this._configureTimer = null;
                }
            }, 100);
        };

        const _origSerialize = nodeType.prototype.serialize;
        nodeType.prototype.serialize = function () {
            const d = _origSerialize ? _origSerialize.apply(this, arguments) : {};
            if (!d.id    && this.id)            d.id    = this.id;
            if (!d.order && this.order != null) d.order = this.order;
            if (!d.mode  && this.mode  != null) d.mode  = this.mode;
            d.properties = { ...this.properties };
            if (!d.pos   && this.pos)   d.pos   = [...this.pos];
            if (!d.size  && this.size)  d.size  = [...this.size];
            if (!d.flags && this.flags) d.flags = { ...this.flags };
            return d;
        };

        nodeType.prototype.onAdded = function () {
            attachVueDblClick(this);
            attachVueLinkClick(this);
            let tries = 0;
            this._addedTimer = setInterval(() => {
                applyNodeStyle(this, false);
                if (!this._domWidthSynced && hasVueDomNode(this)) {
                    const cv = LGraphCanvas.active_canvas || app.canvas;
                    if (cv?.ds) {
                        const sc = cv.ds.scale || 1;
                        for (const sel of vueSels(this.id)) {
                            const el = document.querySelector(sel);
                            if (!el) continue;
                            const domW = el.getBoundingClientRect().width;
                            if (domW > 0) {
                                this.size[0] = Math.round(domW / sc);
                                this._lastWidth = this.size[0];
                                this._domWidthSynced = true;
                                break;
                            }
                        }
                    }
                }
                if (++tries >= 10 || this._removed) {
                    clearInterval(this._addedTimer);
                    this._addedTimer = null;
                }
            }, 80);
        };

        nodeType.prototype.onRemoved = function () {
            this._removed = true;
            if (this._addedTimer)        { clearInterval(this._addedTimer);        this._addedTimer        = null; }
            if (this._configureTimer)    { clearInterval(this._configureTimer);    this._configureTimer    = null; }
            if (this._posTimer)          { clearInterval(this._posTimer);          this._posTimer          = null; }
            if (this._stylePanel) {
                if (this._stylePanel._raf) cancelAnimationFrame(this._stylePanel._raf);
                this._stylePanel.remove(); this._stylePanel = null;
            }
            removeTextEditor(this);
            detachVueDblClick(this);
            detachVueLinkClick(this);
            removeNodeStyle(this.id);
            clearVueSelCache(this.id);
        };

        nodeType.prototype.onDrawBackground = function (ctx) {
            ctx.save();
            const p = this.properties, r = p.borderRadius || 0, w = this.size[0], h = this.size[1];
            if (p.backgroundAlpha > 0) {
                const hasShadowOnly = p.shadowBlur > 0 && !(p.borderEnabled && p.borderWidth > 0);
                if (hasShadowOnly) { ctx.shadowColor = p.shadowColor; ctx.shadowBlur = p.shadowBlur; }
                ctx.beginPath(); ctx.roundRect(0,0,w,h,r);
                ctx.fillStyle = hexToRGBA(p.backgroundColor, p.backgroundAlpha); ctx.fill();
                ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
            }
            if (!this.isEditing && p.borderEnabled && p.borderWidth > 0) {
                if (p.shadowBlur > 0) { ctx.shadowColor = p.shadowColor; ctx.shadowBlur = p.shadowBlur; }
                ctx.strokeStyle = p.borderColor; ctx.lineWidth = p.borderWidth;
                ctx.beginPath(); ctx.roundRect(0,0,w,h,r); ctx.stroke();
                ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
            }
            if (!this.isEditing) {
                ctx.save();
                ctx.beginPath(); ctx.roundRect(0, 0, w, h, r); ctx.clip();
                drawNodeText(ctx, this);
                ctx.restore();
            }
            if (this.flags?.pinned) { ctx.font = "14px Arial,sans-serif"; ctx.fillStyle = "#888"; ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillText("\u{1F4CC}", w-6, 6); }
            ctx.restore();
        };

        nodeType.prototype.onPropertyChanged = function (name, value) {
            if (this.isEditing) syncTextareaStyle(this);
            applyNodeStyle(this, this.isEditing);
            if (name === 'text' || name === 'fontSize' || name === 'lineHeight' || name === 'padding') {
                this._manualHeight = null;
                const newSize = this.computeSize();
                if (newSize[1] !== this.size[1]) {
                    this.setSize([this.size[0], newSize[1]]);
                }
            }
            this.setDirtyCanvas?.(true, true);
            app.graph?.setDirtyCanvas(true);
        };

        nodeType.prototype.onMouseDown = function (evt, pos) {
            if (this.flags?.pinned) return false;
            if (this.isEditing || !this.linkAreas?.length) return false;
            const lx = pos[0], ly = pos[1];
            for (const a of this.linkAreas) {
                if (lx >= a.x && lx <= a.x+a.width && ly >= a.y && ly <= a.y+a.height) { openURL(a.url); return true; }
            }
            return false;
        };

        nodeType.prototype.onDblClick = function () {
            if (!this.isEditing) createTextEditor(this);
            openStylePanel(this);
        };

        nodeType.prototype.onResize = function (size) {
            if (!Array.isArray(size) || size.length < 2) return;
            if (this.isEditing) return;
            const newWidth  = Math.max(size[0], 20);
            const newHeight = Math.max(size[1], 20);
            const prevWidth  = this._lastWidth  ?? this.size[0];
            const prevHeight = this._lastHeight ?? this.size[1];
            const widthChanged  = Math.abs(newWidth  - prevWidth)  > 1;
            const heightChanged = Math.abs(newHeight - prevHeight) > 1;
            this.size[0] = newWidth;
            this._lastWidth  = newWidth;
            this._lastHeight = newHeight;
            let computedHeight = this._lastComputedHeight;
            if (widthChanged || heightChanged) {
                if (widthChanged) this._csKey = undefined;
                computedHeight = this.computeSize()[1];
                this._lastComputedHeight = computedHeight;
            }
            if (heightChanged && !widthChanged) {
                this._manualHeight = newHeight;
                this.size[1] = Math.max(newHeight, computedHeight);
            } else {
                this.size[1] = Math.max(this._manualHeight ?? 0, computedHeight);
            }
            if (this._stylePanel) positionPanel(this);
            app.graph?.setDirtyCanvas(true);
        };

        nodeType.prototype.onShowCustomPanelInfo = function (panel) {
            panel.querySelector('div.property[data-property="Mode"]')?.remove();
            panel.querySelector('div.property[data-property="Color"]')?.remove();
        };
    },

    async setup() {
        ensureSliderCSS();

        _refs.drawNodeTitle = LGraphCanvas.prototype.drawNodeTitle;
        LGraphCanvas.prototype.drawNodeTitle = function (node, ctx) {
            if (node.type === NODE_TYPE) return;
            return _refs.drawNodeTitle.apply(this, arguments);
        };

        _refs.drawNode = LGraphCanvas.prototype.drawNode;
        LGraphCanvas.prototype.drawNode = function (node, ctx) {
            if (node.type !== NODE_TYPE) return _refs.drawNode.apply(this, arguments);
            if (!node.properties) {
                node.properties = { ...DEFAULT_PROPS };
            }
            node.bgcolor = "transparent"; node.color = "#fff0";
            if (hasVueDomNode(node)) {
                node.onDrawBackground(ctx);
                applyNodeStyle(node, node.isEditing);
                drawResizeHandle(ctx, node);
                return;
            }
            node.onDrawBackground(ctx);
            drawResizeHandle(ctx, node);
            return;
        };

        _refs.processMouseDown = LGraphCanvas.prototype.processMouseDown;
        LGraphCanvas.prototype.processMouseDown = function (e) {
            if (this.graph) {
                const cp = this.convertEventToCanvasOffset(e);
                const node = this.graph.getNodeOnPos(cp[0], cp[1], this.visible_nodes);
                if (node?.type === NODE_TYPE && !node.isEditing) {
                    const lx = cp[0] - node.pos[0], ly = cp[1] - node.pos[1];
                    if (node.linkAreas?.length) {
                        for (const a of node.linkAreas) {
                            if (lx >= a.x && lx <= a.x+a.width && ly >= a.y && ly <= a.y+a.height) {
                                openURL(a.url); e.preventDefault(); e.stopPropagation(); return false;
                            }
                        }
                    }
                }
            }
            return _refs.processMouseDown.call(this, e);
        };

        const _mouseState = { down: false, evt: null };
        _refs.onMouseDown_pinned = (e) => { _mouseState.down = true;  _mouseState.evt = e; };
        _refs.onMouseUp_pinned   = ()  => { _mouseState.down = false; };
        document.addEventListener("mousedown", _refs.onMouseDown_pinned, true);
        document.addEventListener("mouseup",   _refs.onMouseUp_pinned,   true);

        _refs.getNodeOnPos = LGraph.prototype.getNodeOnPos;
        LGraph.prototype.getNodeOnPos = function (x, y, nodes, margin) {
            if (nodes && _mouseState.down && _mouseState.evt?.type?.includes("down") && _mouseState.evt?.which === 1) {
                const cv = LGraphCanvas.active_canvas;
                const recent = cv && (LiteGraph.getTime() - (cv.last_mouseclick || 0)) < 300;
                if (!recent) nodes = [...nodes].filter(n => !(n.type === NODE_TYPE && n.flags?.pinned));
            }
            return _refs.getNodeOnPos.apply(this, [x, y, nodes, margin]);
        };

        _refs.closeStylePanels = (e) => {
            if (!app.graph?._nodes) return;
            for (const node of app.graph._nodes) {
                if (node.type !== NODE_TYPE || !node._stylePanel) continue;
                const pr = node._stylePanel.getBoundingClientRect();
                if (e.clientX >= pr.left && e.clientX <= pr.right && e.clientY >= pr.top && e.clientY <= pr.bottom) continue;
                const cv = LGraphCanvas.active_canvas || app.canvas;
                if (cv?.canvas) {
                    const cr = cv.canvas.getBoundingClientRect(), sc = cv.ds?.scale ?? 1, off = cv.ds?.offset ?? [0,0];
                    const nl = cr.left + (node.pos[0]+off[0])*sc, nt = cr.top + (node.pos[1]+off[1])*sc;
                    if (e.clientX >= nl && e.clientX <= nl+node.size[0]*sc && e.clientY >= nt && e.clientY <= nt+node.size[1]*sc) continue;
                }
                if (node._stylePanel._raf) cancelAnimationFrame(node._stylePanel._raf);
                node._stylePanel.remove(); node._stylePanel = null;
            }
        };
        document.addEventListener("mousedown", _refs.closeStylePanels, true);

        _refs.globalDblClick = (e) => {
            if (!app.graph?._nodes) return;
            const cv = LGraphCanvas.active_canvas || app.canvas; if (!cv) return;
            const cp = cv.convertEventToCanvasOffset?.(e); if (!cp) return;
            const node = app.graph.getNodeOnPos(cp[0], cp[1], cv.visible_nodes);
            if (node?.type !== NODE_TYPE) return;
            if (document.getElementById(`${DOM_PREFIX}-panel`)?.contains(e.target)) return;
            if (node._dblClickHandled) return;
            if (!node.isEditing) createTextEditor(node);
            openStylePanel(node);
        };
        document.addEventListener("dblclick", _refs.globalDblClick, true);

        _refs.onMouseWheel = LGraphCanvas.prototype.onMouseWheel;
        LGraphCanvas.prototype.onMouseWheel = function (e) {
            const res = _refs.onMouseWheel.apply(this, arguments);
            this.graph?._nodes?.forEach(n => { if (n.type === NODE_TYPE && n._stylePanel) positionPanel(n); });
            return res;
        };
        _refs.onMouseMove = LGraphCanvas.prototype.onMouseMove;
        LGraphCanvas.prototype.onMouseMove = function (e) {
            const res = _refs.onMouseMove.apply(this, arguments);
            if (this.dragging_canvas) this.graph?._nodes?.forEach(n => { if (n.type === NODE_TYPE && n._stylePanel) positionPanel(n); });
            return res;
        };

        if (!document.getElementById(`${DOM_PREFIX}-badge-css`)) {
            const s = document.createElement("style"); s.id = `${DOM_PREFIX}-badge-css`;
            s.textContent =
                `div.pointer-events-none.fixed.top-0.left-0.z-40[style*="--tb-x"]{display:none!important;}` +
                `[data-testid="node-badge"],.node-badge,[class*="node-badge"],[class*="node_badge"]{display:none!important;}`;
            document.head.appendChild(s);
        }
        const removeBadges = () => {
            document.querySelectorAll(
                `div.pointer-events-none.fixed.top-0.left-0.z-40,` +
                `[data-testid="node-badge"],.node-badge,[class*="node-badge"],[class*="node_badge"]`
            ).forEach(el => {
                if ((el.textContent || "").includes(NODE_TITLE)) el.remove();
            });
        };
        _refs.badgeObs = new MutationObserver(removeBadges);
        _refs.badgeObs.observe(document.body, { childList: true, subtree: false });
        BADGE_DELAYS.forEach(d => setTimeout(removeBadges, d));
    },

    async remove() {
        if (_refs.drawNodeTitle)    LGraphCanvas.prototype.drawNodeTitle    = _refs.drawNodeTitle;
        if (_refs.drawNode)         LGraphCanvas.prototype.drawNode         = _refs.drawNode;
        if (_refs.processMouseDown) LGraphCanvas.prototype.processMouseDown = _refs.processMouseDown;
        if (_refs.getNodeOnPos)     LGraph.prototype.getNodeOnPos           = _refs.getNodeOnPos;
        if (_refs.onMouseWheel)     LGraphCanvas.prototype.onMouseWheel     = _refs.onMouseWheel;
        if (_refs.onMouseMove)      LGraphCanvas.prototype.onMouseMove      = _refs.onMouseMove;
        if (_refs.closeStylePanels)     document.removeEventListener("mousedown", _refs.closeStylePanels,     true);
        if (_refs.globalDblClick)       document.removeEventListener("dblclick",  _refs.globalDblClick,       true);
        if (_refs.onMouseDown_pinned) document.removeEventListener("mousedown", _refs.onMouseDown_pinned, true);
        if (_refs.onMouseUp_pinned)   document.removeEventListener("mouseup",   _refs.onMouseUp_pinned,   true);
        if (_refs.badgeObs) _refs.badgeObs.disconnect();
        document.getElementById(`${DOM_PREFIX}-badge-css`)?.remove();
        document.getElementById(`${DOM_PREFIX}-slider-css`)?.remove();
    },
});
