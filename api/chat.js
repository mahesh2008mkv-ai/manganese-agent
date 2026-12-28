module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({error: 'Use POST'});
  const q = String((req.body && req.body.q) || '').trim().slice(0, 500);
  if (!q) return res.status(400).json({error: 'Type a question.'});
  const rules = 'You are a manganese research agent. For a district, report: reserves (figure, year, source), known mines, geology, limitations, next steps. Never invent figures. Satellite clues do not prove manganese. If no district is named, ask for it. Under 300 words.';
  let status = 0;
  for (const [model, search] of [['gemini-3.8-flash', true], ['gemini-3.8-flash', false], ['gemini-3.5-flash-lite', false]]) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY},
        body: JSON.stringify({
          systemInstruction: {parts: [{text: rules}]},
          contents: [{role: 'user', parts: [{text: q}]}],
          ...(search && {tools: [{google_search: {}}]})
        })
      });
      status = r.status;
      const d = await r.json();
      const answer = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      if (answer) return res.status(200).json({answer: answer + (search ? '' : '\n\nNo web search used. Verify these facts.')});
      console.error(model, status, d.error?.message);
    } catch (e) {
      console.error(model, e.message);
    }
  }
  res.status(502).json({error: 'AI error ' + status + '. Please try again.'});
};
module.exports.config = {maxDuration: 60};
