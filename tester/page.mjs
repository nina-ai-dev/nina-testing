// The tester's eyes and hands on a page: one plain page script, so it runs alike through Playwright's page.evaluate
// (Chromium) and through Runtime.evaluate on the Pocket's WebView (tests/android/app.mjs), where Playwright's own
// locators cannot reach. snap(): the visible text and the numbered controls, through open shadow roots and
// same-origin frames (her side page is an iframe), and only what a person sees: nothing folded in a closed <details>,
// no text that takes no room on the screen; click(n), type(n, text): act by a number from the latest snap.
export const LIB = `window.__t = (() => {
  const docs = () => { const out = []; const add = (d) => { out.push(d); for (const f of d.querySelectorAll("iframe,frame")) { try { if (f.contentDocument) add(f.contentDocument); } catch (e) {} } }; add(document); return out; };
  const each = (cb) => { const walk = (root) => { for (const e of root.querySelectorAll("*")) { cb(e); if (e.shadowRoot) walk(e.shadowRoot); } }; for (const d of docs()) walk(d); };
  const up = (e) => e.parentElement || (e.parentNode && e.parentNode.host) || null;
  const folded = (e) => { for (let a = e, c = null; a; c = a, a = up(a)) if (a.tagName === "DETAILS" && !a.open && !(c && c.tagName === "SUMMARY")) return a !== e; return false; };
  const vis = (e) => { if (folded(e)) return false; const r = e.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; const s = e.ownerDocument.defaultView.getComputedStyle(e); return s.visibility !== "hidden" && s.display !== "none"; };
  const inter = (e) => /^(BUTTON|A|INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(e.tagName) || ["button","tab","link","switch","checkbox","menuitem"].includes(e.getAttribute("role")) || e.hasAttribute("onclick");
  const byRef = (n) => { let hit = null; each((e) => { if (!hit && e.dataset && e.dataset.tref == String(n)) hit = e; }); return hit; };
  return {
    snap() { let n = 0; const out = []; each((e) => { if (e.dataset) delete e.dataset.tref; });
      each((e) => { if (!inter(e) || !vis(e)) return; e.dataset.tref = ++n;
        const name = (e.getAttribute("aria-label") || e.innerText || e.value || e.placeholder || e.title || "").replace(/\\s+/g, " ").trim().slice(0, 60);
        const kind = e.tagName === "SUMMARY" ? (e.parentElement && e.parentElement.open ? "section-open" : "section-folded") : (e.getAttribute("role") || e.tagName.toLowerCase()) + (e.tagName === "INPUT" ? ":" + e.type : "");
        out.push("[" + n + "] " + kind + " \\"" + name + "\\""); });
      const lines = []; const hidden = (e) => { const st = e.ownerDocument.defaultView.getComputedStyle(e); return st.display === "none" || st.visibility === "hidden"; };
      const onScreen = (tn) => { const r = tn.ownerDocument.createRange(); r.selectNodeContents(tn); return [...r.getClientRects()].some((b) => b.width > 0 && b.height > 0); };
      const walkT = (n) => { if (n.nodeType === 3) { const t = n.textContent.replace(/\\s+/g, " ").trim(); if (t && onScreen(n)) lines.push(t); return; }
        if (n.nodeType === 1) { if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|IFRAME|FRAME)$/.test(n.tagName) || hidden(n)) return;
          if (n.tagName === "DETAILS" && !n.open) { for (const c of n.children) if (c.tagName === "SUMMARY") walkT(c); return; }
          if (n.shadowRoot) walkT(n.shadowRoot); }
        for (const c of n.childNodes) walkT(c); };
      for (const d of docs()) { if (d.body) { walkT(d.body); lines.push("---"); } }
      const all = lines.join("\\n"), cap = window.__tcap || 16000; const text = all.length > cap ? all.slice(0, cap) + "\\n(… " + (all.length - cap) + " more characters not shown)" : all;
      return "TEXT:\\n" + text + "\\n\\nCONTROLS:\\n" + out.join("\\n"); },
    click(n) { const e = byRef(n); if (!e) return "no such control"; e.scrollIntoView({ block: "center" }); e.click(); return "clicked"; },
    type(n, text) { const e = byRef(n); if (!e) return "no such control"; e.focus(); e.value = text; e.dispatchEvent(new Event("input", { bubbles: true }));
      for (const t of ["keydown", "keypress", "keyup"]) e.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      if (e.form && e.form.requestSubmit) e.form.requestSubmit(); return "typed and Enter"; },
  };
})(); "ok"`;
