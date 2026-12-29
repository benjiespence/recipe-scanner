// Unit normalizing for recipe ingredients and temperatures.
// Metric comes first, imperial in parentheses. Values the app converted are
// wrapped in [[double brackets]]; the document builder prints those in red.
// Volume uses the bar convention of 30 ml per fluid ounce (1/4 oz. = 7.5 ml).
(function () {
  const ML = { tsp: 5, tbsp: 15, floz: 30, c: 240, pt: 480, qt: 960, gal: 3840 };
  const G = { oz: 28.35, lb: 453.6 };
  const UNIT = {
    tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', t: 'tsp',
    tbsp: 'tbsp', tbs: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
    c: 'c', cup: 'c', cups: 'c', pt: 'pt', pint: 'pt', pints: 'pt',
    qt: 'qt', quart: 'qt', quarts: 'qt', gal: 'gal', gallon: 'gal', gallons: 'gal',
    oz: 'oz', ounce: 'oz', ounces: 'oz', 'fl oz': 'floz', 'fl. oz': 'floz', floz: 'floz', 'fluid ounce': 'floz', 'fluid ounces': 'floz',
    lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
    g: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml', l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l'
  };
  const unitKey = u => UNIT[String(u || '').toLowerCase().replace(/\.(?=\s|$)/g, '').replace(/\s+/g, ' ').trim()] || '';
  const FRAC = { '¼': .25, '½': .5, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875 };

  // "1 1/2" -> 1.5, "1-1/2" -> 1.5, "½" -> 0.5, "2.5" -> 2.5
  function num(s) {
    s = String(s).trim().replace(/(\d)\s*([¼½¾⅓⅔⅛⅜⅝⅞])/g, '$1 $2');
    let m = s.match(/^(\d+)[\s-]+(\d+)\/(\d+)$/); if (m) return +m[1] + m[2] / m[3];
    m = s.match(/^(\d+)\s+([¼½¾⅓⅔⅛⅜⅝⅞])$/); if (m) return +m[1] + FRAC[m[2]];
    m = s.match(/^(\d+)\/(\d+)$/); if (m) return m[1] / m[2];
    if (FRAC[s] != null) return FRAC[s];
    return /^\d*\.?\d+$/.test(s) ? +s : NaN;
  }
  // "2-3" or "2 to 3" -> [2,3]; "1 1/2" -> [1.5]
  function qtys(s) {
    s = String(s || '').trim(); if (!s) return null;
    const one = num(s); if (!isNaN(one)) return [one];
    const parts = s.split(/\s*(?:–|—|-|to)\s*/);
    if (parts.length === 2) { const a = num(parts[0]), b = num(parts[1]); if (!isNaN(a) && !isNaN(b)) return [a, b]; }
    return null;
  }
  const trim0 = n => String(n).replace(/\.0$/, '');
  const fmtMl = n => trim0((Math.round(n * 2) / 2).toFixed(1));
  const fmtG = n => n < 1 ? trim0(n.toFixed(1)) : String(Math.round(n));
  const fmtOz = n => trim0(n.toFixed(n < 0.1 ? 2 : 1));
  const range = (q, f) => q.map(f).join('–');

  // Abbreviations are written without periods (oz, c, tsp, tbsp, lb).
  const imperialText = (qty, unit) => [String(qty || '').trim(), String(unit || '').trim().replace(/\.(?=\s|$)/g, '')].filter(Boolean).join(' ');
  const join = (...a) => a.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  // ing = {qty, unit, metricQty, metricUnit, item, liquid, grams, about, garnish}
  function formatIngredient(ing) {
    if (typeof ing === 'string') return ing;
    if (!ing || typeof ing !== 'object') return '';
    if (ing.group) return String(ing.group).replace(/:\s*$/, '') + ':';
    if (ing.garnish) {
      const line = join(imperialText(ing.qty, ing.unit), String(ing.item || '').trim());
      return /garnish/i.test(line) ? line : line + ', for garnish';
    }
    const item = String(ing.item || '').trim();
    const q = qtys(ing.qty), u = unitKey(ing.unit), mq = qtys(ing.metricQty), mu = unitKey(ing.metricUnit);
    const orig = imperialText(ing.qty, ing.unit);
    const about = String(ing.about || '').trim();
    const grams = +ing.grams > 0 ? +ing.grams : 0;

    // metric written on the recipe
    if (mq && (mu === 'g' || mu === 'ml' || mu === 'kg' || mu === 'l')) {
      const mText = mu === 'g' ? range(mq, fmtG) + 'g' : mu === 'kg' ? range(mq, n => trim0(n)) + ' kg'
        : mu === 'l' ? range(mq, n => trim0(n)) + ' L' : range(mq, fmtMl) + ' ml';
      if (orig) return join(mText, '(' + orig + ')', item);                 // both given: all black
      const toOz = mu === 'g' ? n => n / G.oz : mu === 'kg' ? n => n * 1000 / G.oz : mu === 'l' ? n => n * 1000 / ML.floz : n => n / ML.floz;
      return join(mText, '[[(' + range(mq, n => fmtOz(toOz(n))) + ' oz)]]', item);
    }
    // imperial weight
    if (q && (u === 'lb' || (u === 'oz' && !ing.liquid))) {
      return join('[[' + range(q, n => fmtG(n * G[u])) + 'g]]', '(' + orig + ')', item);
    }
    // dry goods by the cup: use Claude's weight estimate
    if (q && (u === 'c' || u === 'pt' || u === 'qt' || u === 'gal') && !ing.liquid && grams) {
      return join('[[' + fmtG(grams) + 'g (' + fmtOz(grams / G.oz) + ' oz)]]', item);
    }
    // spoons and fluid ounces keep the original measure in parentheses
    if (q && (u === 'tsp' || u === 'tbsp' || u === 'floz' || u === 'oz')) {
      return join('[[' + range(q, n => fmtMl(n * ML[u === 'oz' ? 'floz' : u])) + ' ml]]', '(' + orig + ')', item);
    }
    // cups, pints, quarts of liquid
    if (q && ML[u]) {
      const ml = q.map(n => n * ML[u]);
      return join('[[' + ml.map(fmtMl).join('–') + ' ml (' + ml.map(n => fmtOz(n / ML.floz)).join('–') + ' oz)]]', item);
    }
    // counts, packages, zest of a lemon: estimated weight, original count after
    if (grams) {
      return join('[[' + fmtG(grams) + 'g (' + fmtOz(grams / G.oz) + ' oz)]]', item, '(' + (about || 'about ' + orig) + ')');
    }
    return join(orig, item);
  }

  // Temperatures: "350 F", "350 degrees", "350° F" -> "350°F"
  function fixTemps(s) {
    return String(s || '')
      .replace(/(\d+)\s*(?:°|º|˚)?\s*(?:degrees?\s*)?(?:F\b|Fahrenheit\b)/g, '$1°F')
      .replace(/(\d+)\s*(?:°|º|˚|degrees?)\s*(?:C\b|Celsius\b)/gi, '$1°C')
      .replace(/(\d+)\s*(?:°|º|˚|\s+degrees?\b)(?!\s*[FC]\b)/gi, (m, n) => +n >= 150 ? n + '°F' : m);
  }

  // Garnish lines from the ingredient list -> "Garnish with a lime wheel and a mint sprig." ('' if none)
  const GARNISH = /\bfor (?:the )?garnish\b|^\s*garnish(?:es)?\s*[:\-–]/i;
  function garnishStep(lines) {
    const names = (lines || []).filter(l => GARNISH.test(l)).map(l => {
      let s = String(l).replace(/\[\[|\]\]/g, '')
        .replace(/^\s*garnish(?:es)?\s*[:\-–]\s*/i, '')
        .replace(/\s*\(?\s*,?\s*(?:optional,?\s*)?for (?:the )?garnish\s*\)?/ig, '')
        .replace(/[\s,;.]+$/, '').trim();
      s = s.replace(/^(?:1|one)\s+(?=\S)/i, '');
      // common garnish words capitalized only because they start the line
      s = s.replace(/^(Orange|Lemon|Lime|Grapefruit|Mint|Cherry|Cherries|Olive|Olives|Nutmeg|Cinnamon|Pineapple|Apple|Cucumber|Basil|Rosemary|Thyme|Sage|Edible|Dehydrated|Fresh|Freshly|Grated|Ground|Expressed|Flamed|Candied|Brandied|Toasted|Shaved|Salt|Sugar|Cocoa|Star)\b/, w => w.toLowerCase());
      // no article for plurals and things you sprinkle
      const mass = /^(grated|ground|freshly|shaved|toasted)\b|\b(nutmeg|cinnamon|salt|sugar|zest|pepper|cocoa|powder|spray|mist|rim)$|s$/i;
      if (s && !/^(\d|a |an |the |some )/i.test(s) && !mass.test(s)) s = (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
      return s;
    }).filter(Boolean);
    if (!names.length) return '';
    const list = names.length < 3 ? names.join(' and ') : names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
    return 'Garnish with ' + list + '.';
  }

  // Methods Doc text -> [{name, steps:[...]}]. Method names stand alone; steps start with "-", "*", "•" or "1.".
  // Lines starting with # are notes. Google's export escapes some characters with "\", which is removed.
  function parseMethods(text) {
    const out = []; let cur = null;
    String(text || '').split(/\r?\n/).forEach(raw => {
      const line = raw.replace(/\\(.)/g, '$1').trim();
      if (!line || line.startsWith('#')) return;
      const step = line.match(/^(?:[-*•–]|\d+[.)])\s*(.+)$/);
      if (step) { if (cur) cur.steps.push(step[1].trim()); }
      else { cur = { name: line.replace(/:$/, ''), steps: [] }; out.push(cur); }
    });
    return out.filter(m => m.steps.length);
  }
  // Fill a method's steps with the garnish; drop the {garnish} line when there is none.
  function methodSteps(steps, ingLines) {
    const g = garnishStep(ingLines);
    return steps.map(s => /\{garnish\}/i.test(s) ? (g ? s.replace(/\{garnish\}/i, g).replace(/\.\./, '.') : '') : s).filter(s => s.trim());
  }

  window.RecipeUnits = { formatIngredient, fixTemps, num, qtys, garnishStep, parseMethods, methodSteps };
})();
