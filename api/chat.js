const D = [
 ['balaghat|bharweli|ukwa|tirodi', 'Balaghat (Madhya Pradesh)', 47, 'Bharweli, Ukwa, Tirodi', 'Sausar Group, manganese in metamorphosed sediments (gondite)', 'MOIL figures: Bharweli 24.60 Mt, Ukwa 13.71 Mt, Tirodi 0.68 Mt.'],
 ['ballari|bellary|sandur|deogiri', 'Ballari, including the Sandur belt (Karnataka)', 23, 'Deogiri and Subbarayanahalli area, Sandur', 'Sandur schist belt, manganese with iron formations and phyllites', 'The district was split in 2021; the figure is for the district as recorded in 2020.'],
 ['keonjhar|kendujhar|joda|barbil', 'Keonjhar (Odisha)', 116, 'Joda-Barbil area', 'Iron Ore Group shales'],
 ['sundargarh|sundergarh|koira', 'Sundargarh (Odisha)', 52, 'Koira area', 'Iron Ore Group shales'],
 ['bolangir|balangir', 'Bolangir (Odisha)', 2, '', 'Eastern Ghats rocks'],
 ['chitradurga', 'Chitradurga (Karnataka)', 31, '', 'Chitradurga schist belt'],
 ['tumakuru|tumkur', 'Tumakuru (Karnataka)', 30, '', 'Chitradurga schist belt'],
 ['uttara kannada|north kanara', 'Uttara Kannada (Karnataka)', 29, '', 'Dharwar rocks with lateritic cover'],
 ['shivamogga|shimoga', 'Shivamogga (Karnataka)', 4, '', 'Dharwar schist belts'],
 ['belagavi|belgaum', 'Belagavi (Karnataka)', 3, '', 'Lateritic cover over older rocks'],
 ['jabalpur', 'Jabalpur (Madhya Pradesh)', 10, '', 'Older metamorphosed sediments'],
 ['chhindwara', 'Chhindwara (Madhya Pradesh)', 2, '', 'Sausar Group'],
 ['bhandara|dongri|chikla', 'Bhandara (Maharashtra)', 0, 'Dongri Buzurg, Chikla', 'Sausar Group'],
 ['nagpur|kandri|mansar|gumgaon', 'Nagpur (Maharashtra)', 0, 'Kandri, Mansar, Gumgaon', 'Sausar Group']
];

const report = ([, name, mt, places, geology, note]) => [
  name,
  'Total resources: ' + (mt ? 'about ' + mt + ' million tonnes (IBM, as on 1 April 2020). This includes reserves and remaining resources.' : 'no district figure is stored here. Check the IBM Indian Minerals Yearbook.'),
  'Known places: ' + (places || 'not stored; check IBM or GSI records.'),
  'Geology: ' + geology + '.',
  note || '',
  'Next steps: search this district on the map, check high-potential patches against geological maps, then sample in the field.',
  'The map shows potential from the surface, not proven ore.'
].filter(Boolean).join('\n\n');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({error: 'Use POST'});
  const q = String((req.body && req.body.q) || '').trim().slice(0, 500);
  if (!q) return res.status(400).json({error: 'Type a question.'});

  const b = req.body || {};
  const district = String(b.district || '').trim().slice(0, 60);
  const mapResult = String(b.mapResult || '').trim().slice(0, 200);
  if (b.report && district) {
    const hit = D.find(d => new RegExp('\\b(' + d[0] + ')\\b', 'i').test(district));
    if (hit) {
      const [, name, mt, places, geology, note] = hit;
      const parts = {
        reserves: 'Total resources: ' + (mt ? 'about ' + mt + ' million tonnes (IBM National Mineral Inventory, 1 April 2020; reserves plus remaining resources).' : 'no district figure stored. Check the IBM Indian Minerals Yearbook.') + (note ? ' ' + note : ''),
        mines: 'Known places: ' + (places || 'not stored; check IBM or GSI records.'),
        geology: 'Geology: ' + geology + '.',
        next: 'Next steps: compare high-potential patches with geological maps, then sample in the field. The map is not proof of ore.'
      };
      const want = (Array.isArray(b.want) ? b.want : []).filter(w => parts[w]);
      const lines = (want.length ? want : Object.keys(parts)).map(w => parts[w]);
      if (mapResult) lines.push('Map result you entered: ' + mapResult + ' (satellite model estimate, not verified).');
      return res.status(200).json({answer: [name, ...lines].join('\n\n')});
    }
  }

  const found = D.filter(d => new RegExp('\\b(' + d[0] + ')\\b', 'i').test(q));
  if (found.length && !/\b(why|how|compare|explain|production|price|latest)\b/i.test(q)) {
    return res.status(200).json({answer: found.map(report).join('\n\n———\n\n')});
  }
  if (/selected (district|region|area)/i.test(q)) {
    return res.status(200).json({answer: 'I can’t see the map. Type the district name, for example: Balaghat or Bellary.'});
  }

  const rules = 'You answer for a student manganese exploration project. Be direct, under 150 words, plain text. Never invent figures; say when unsure. You have no live web search. Satellites cannot establish reserves. India total resources on 1 April 2020: 503.62 million tonnes, of which reserves 75.04. Stored district facts: ' + found.map(report).join(' ');
  const body = fast => JSON.stringify({
    systemInstruction: {parts: [{text: rules}]},
    contents: [{role: 'user', parts: [{text: q}]}],
    ...(fast && {generationConfig: {thinkingConfig: {thinkingLevel: 'minimal'}}})
  });

  let problem = 'no reply';
  for (const [model, fast] of [['gemini-3.5-flash-lite', true], ['gemini-3.5-flash-lite', false], ['gemini-3.1-flash-lite', false]]) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': (process.env.GEMINI_API_KEY || '').trim()},
        body: body(fast),
        signal: AbortSignal.timeout(15000)
      });
      const d = await r.json();
      const answer = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      if (answer) return res.status(200).json({answer});
      problem = r.status + ' ' + String(d.error?.message || 'empty answer').slice(0, 160);
    } catch (e) {
      problem = e.message;
    }
    console.error(model, problem);
  }
  res.status(502).json({error: 'AI error: ' + problem});
};
module.exports.config = {maxDuration: 60};
