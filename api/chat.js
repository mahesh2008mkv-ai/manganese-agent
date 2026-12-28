module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({error: 'Use POST'});
  const q = String((req.body && req.body.q) || '').trim().slice(0, 500);
  if (!q) return res.status(400).json({error: 'Type a question.'});

  const rules = [
    'You are the research agent of the student project "Using AI/ML and Space Technology to Identify Manganese Reserves and Overcome Production Shortfalls".',
    'Project facts: manganese matters for steel, ferroalloys and batteries. The project cites NITI Aayog for India FY2024-25: about 3.8 Mt production against 10.4 Mt apparent consumption (about 37%).',
    'Method: satellite data plus geology and known occurrences, cloud masking, feature extraction, Random Forest, validation, then a map with classes Lower, Moderate, Higher potential and Priority for field checking.',
    'The map prototype uses Sentinel-2 band ratios and SRTM slope only; it does not yet use geological layers, ASTER or Landsat.',
    'Always separate published reserves from predicted potential. Satellites see only the surface and cannot establish reserves, grade or tonnage. Field sampling and drilling are needed.',
    'For a district, report: published reserves or resources (figure, year, source), known mines, geology, how to read the map there, limitations, next steps.',
    'Never invent figures. If no district is named, ask for it. Plain text, under 300 words.'
  ].join(' ');

  const tries = [['gemini-3.8-flash', true], ['gemini-3.8-flash', false], ['gemini-3.5-flash-lite', false], ['gemini-3.1-flash-lite', false]];
  let problem = 'no reply';
  for (const [model, search] of tries) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': (process.env.GEMINI_API_KEY || '').trim()},
        body: JSON.stringify({
          systemInstruction: {parts: [{text: rules}]},
          contents: [{role: 'user', parts: [{text: q}]}],
          ...(search && {tools: [{google_search: {}}]})
        })
      });
      const d = await r.json();
      const answer = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      if (answer) return res.status(200).json({answer: answer + (search ? '' : '\n\nNo web search used. Verify these facts.')});
      problem = r.status + ' ' + String(d.error?.message || 'empty answer').slice(0, 160);
    } catch (e) {
      problem = e.message;
    }
    console.error(model, problem);
  }
  res.status(502).json({error: 'AI error: ' + problem});
};
module.exports.config = {maxDuration: 60};

