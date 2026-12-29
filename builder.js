// Builds a cookbook-format .docx from a recipe object, using the cookbook template.
// recipe = {title, yields, note, ingredients:[line], tools:[line], steps:[line], footer}
// An ingredient line that ends with ":" becomes a bold italic subheading.
(function () {
  const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const el = (doc, name) => doc.createElementNS(NS, 'w:' + name);
  const kids = (node, name) => Array.from(node.childNodes).filter(n => n.nodeType === 1 && n.localName === name);
  const all = (node, name) => Array.from(node.getElementsByTagNameNS(NS, name));
  const style = p => { const s = all(p, 'pStyle')[0]; return s ? s.getAttributeNS(NS, 'val') : ''; };
  const hasText = p => all(p, 't').some(t => t.textContent.trim());

  function setRunText(doc, r, parts) {
    Array.from(r.childNodes).forEach(c => { if (!(c.nodeType === 1 && c.localName === 'rPr')) r.removeChild(c); });
    parts.forEach(part => {
      if (part === '\t') { r.appendChild(el(doc, 'tab')); return; }
      const t = el(doc, 't'); t.setAttribute('xml:space', 'preserve'); t.textContent = part; r.appendChild(t);
    });
  }
  function setBoldItalic(doc, r) {
    let rPr = kids(r, 'rPr')[0];
    if (!rPr) { rPr = el(doc, 'rPr'); r.insertBefore(rPr, r.firstChild); }
    ['b', 'bCs', 'i', 'iCs'].forEach(n => kids(rPr, n).forEach(x => rPr.removeChild(x)));
    const anchor = kids(rPr, 'rFonts')[0];
    const ref = anchor ? anchor.nextSibling : rPr.firstChild;
    ['b', 'bCs', 'i', 'iCs'].forEach(n => { const x = el(doc, n); x.setAttributeNS(NS, 'w:val', '1'); rPr.insertBefore(x, ref); });
  }
  // rPr children must follow the schema order; color goes before these
  const AFTER_COLOR = ['spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd',
    'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'];
  function setRed(doc, r) {
    let rPr = kids(r, 'rPr')[0];
    if (!rPr) { rPr = el(doc, 'rPr'); r.insertBefore(rPr, r.firstChild); }
    kids(rPr, 'color').forEach(x => rPr.removeChild(x));
    const c = el(doc, 'color'); c.setAttributeNS(NS, 'w:val', 'FF0000');
    const ref = Array.from(rPr.childNodes).find(n => n.nodeType === 1 && AFTER_COLOR.includes(n.localName));
    rPr.insertBefore(c, ref || null);
  }
  // "[[50g (1.7 oz.)]] cinnamon sticks" -> [{text:'50g (1.7 oz.)', red:true}, {text:' cinnamon sticks'}]
  function splitRed(s) {
    const out = []; const re = /\[\[([\s\S]*?)\]\]/g; let i = 0, m;
    while ((m = re.exec(s))) { if (m.index > i) out.push({ text: s.slice(i, m.index) }); out.push({ text: m[1], red: true }); i = re.lastIndex; }
    if (i < s.length || !out.length) out.push({ text: s.slice(i) });
    return out;
  }
  function para(doc, proto, parts, bi) {
    const p = proto.cloneNode(true);
    const runs = kids(p, 'r');
    let keep = runs.find(r => all(r, 't').length) || runs[0];
    runs.forEach(r => { if (r !== keep) p.removeChild(r); });
    if (!keep) { keep = el(doc, 'r'); p.appendChild(keep); }
    const segs = [];
    parts.forEach(part => part === '\t' ? segs.push({ text: '\t' }) : segs.push(...splitRed(part)));
    segs.forEach(s => {
      const r = keep.cloneNode(true);
      setRunText(doc, r, [s.text]);
      if (bi) setBoldItalic(doc, r);
      if (s.red) setRed(doc, r);
      p.insertBefore(r, keep);
    });
    p.removeChild(keep);
    return p;
  }
  function stepPara(doc, proto, n, text) {
    const p = para(doc, proto, [n + '.', '\t', text]);
    const pPr = kids(p, 'pPr')[0];
    if (pPr) {
      kids(pPr, 'numPr').forEach(x => pPr.removeChild(x));
      kids(pPr, 'tabs').forEach(x => pPr.removeChild(x));
      let ind = kids(pPr, 'ind')[0];
      if (!ind) { ind = el(doc, 'ind'); pPr.appendChild(ind); }
      ['firstLine', 'hanging', 'left', 'start'].forEach(a => ind.removeAttributeNS(NS, a));
      ind.setAttributeNS(NS, 'w:left', '360'); ind.setAttributeNS(NS, 'w:hanging', '360');
      const tabs = el(doc, 'tabs'), tab = el(doc, 'tab');
      tab.setAttributeNS(NS, 'w:val', 'left'); tab.setAttributeNS(NS, 'w:pos', '360'); tabs.appendChild(tab);
      const before = kids(pPr, 'suppressAutoHyphens')[0] || kids(pPr, 'spacing')[0] || ind;
      pPr.insertBefore(tabs, before);
    }
    return p;
  }
  function fillCell(doc, tc, proto, lines) {
    kids(tc, 'p').forEach(p => tc.removeChild(p));
    if (!lines.length) lines = [''];
    lines.forEach(line => {
      const head = /:\s*$/.test(line) && line.trim().length > 1;
      tc.appendChild(para(doc, proto, [head ? line.replace(/:\s*$/, '') : line], head));
    });
  }
  function splitColumns(lines) {
    if (lines.length < 4) return [lines, []];
    let cut = Math.ceil(lines.length / 2);
    while (cut > 1 && /:\s*$/.test(lines[cut - 1])) cut--;   // never end a column on a subheading
    // start the right column at a subheading if one is close by
    for (let d = 0; d <= 2; d++) {
      if (cut + d < lines.length && /:\s*$/.test(lines[cut + d]) && cut + d > 1) { cut = cut + d; break; }
    }
    return [lines.slice(0, cut), lines.slice(cut)];
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Keeps what Claude first read (before any edits) inside the .docx as a custom XML part,
  // so later edits can be compared with the original reading. Word keeps these parts when saving.
  const SCAN_NS = 'urn:recipe-scanner:scan';
  async function addScanPart(zip, scan) {
    let n = 1;
    while (zip.file('customXML/item' + n + '.xml') || zip.file('customXml/item' + n + '.xml')) n++;
    const uuid = (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16))).toUpperCase();
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    zip.file('customXML/item' + n + '.xml', head + '<scan xmlns="' + SCAN_NS + '">' + esc(JSON.stringify(scan)) + '</scan>');
    zip.file('customXML/itemProps' + n + '.xml', head + '<ds:datastoreItem ds:itemID="{' + uuid + '}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="' + SCAN_NS + '"/></ds:schemaRefs></ds:datastoreItem>');
    zip.file('customXML/_rels/item' + n + '.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps' + n + '.xml"/></Relationships>');
    const ct = await zip.file('[Content_Types].xml').async('string');
    zip.file('[Content_Types].xml', ct.replace('</Types>', '<Override ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml" PartName="/customXML/itemProps' + n + '.xml"/></Types>'));
    const relPath = 'word/_rels/document.xml.rels';
    const rels = await zip.file(relPath).async('string');
    zip.file(relPath, rels.replace('</Relationships>', '<Relationship Id="rIdScan' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXML/item' + n + '.xml"/></Relationships>'));
  }

  function firstRowOnly(tbl) { kids(tbl, "tr").slice(1).forEach(tr => tbl.removeChild(tr)); return tbl; }

  async function buildRecipeDocx(recipe, templateB64) {
    const zip = await JSZip.loadAsync(templateB64, { base64: true });
    const xml = await zip.file('word/document.xml').async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const body = all(doc, 'body')[0];
    const blocks = Array.from(body.childNodes).filter(n => n.nodeType === 1);
    const ps = blocks.filter(n => n.localName === 'p');
    const tbls = blocks.filter(n => n.localName === 'tbl');
    const titleP = ps.find(p => style(p) === 'Heading1');
    const yieldP = ps[ps.indexOf(titleP) + 1];
    const noteP = ps[ps.indexOf(titleP) + 2];
    const headP = ps.find(p => style(p) === 'Heading2');
    const stepP = ps.find(p => all(p, 'numPr').length);
    const ingTbl = tbls[0], toolTbl = tbls[1];
    const lineP = all(ingTbl, 'p').find(hasText);
    const toolP = all(toolTbl, 'p').find(hasText) || lineP;
    const sectPr = kids(body, 'sectPr')[0];

    const clean = a => (a || []).map(s => String(s).trim()).filter(Boolean);
    const ings = clean(recipe.ingredients), tools = clean(recipe.tools), steps = clean(recipe.steps);
    blocks.forEach(b => body.removeChild(b));
    const add = n => body.appendChild(n);

    add(para(doc, titleP, [recipe.title || 'Untitled recipe']));
    if ((recipe.yields || '').trim()) add(para(doc, yieldP, ['(Yields ' + recipe.yields.trim().replace(/^yields?\s*/i, '') + ')']));
    if ((recipe.note || '').trim()) add(para(doc, noteP, [recipe.note.trim()]));

    add(para(doc, headP, ['INGREDIENTS']));
    const t1 = firstRowOnly(ingTbl.cloneNode(true)); const cells = all(t1, 'tc'); const [left, right] = splitColumns(ings);
    fillCell(doc, cells[0], lineP, left); if (cells[1]) fillCell(doc, cells[1], lineP, right);
    add(t1);

    if (tools.length) {
      add(para(doc, headP, ['TOOLS']));
      const t2 = firstRowOnly(toolTbl.cloneNode(true)); fillCell(doc, all(t2, 'tc')[0], toolP, tools); add(t2);
    }
    add(para(doc, headP, ['INSTRUCTIONS']));
    if (!steps.length) add(para(doc, lineP, ['']));
    steps.forEach((s, i) => add(stepPara(doc, stepP, i + 1, s.replace(/^\s*\d+[.)]\s*/, ''))));
    if (sectPr) add(sectPr);

    all(doc, 'p').forEach(p => p.removeAttribute('w14:paraId'));
    let out = new XMLSerializer().serializeToString(doc);
    if (!out.startsWith('<?xml')) out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + out;
    zip.file('word/document.xml', out);
    if (recipe.scan) await addScanPart(zip, recipe.scan);
    const footer = await zip.file('word/footer1.xml').async('string');
    zip.file('word/footer1.xml', footer.replace('>Section Title<', '>' + esc(recipe.footer || '') + '<'));
    return zip.generateAsync({ type: 'base64', compression: 'DEFLATE',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  window.buildRecipeDocx = buildRecipeDocx;
})();
