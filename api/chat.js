module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({error: 'Use POST'});
  const q = String((req.body && req.body.q) || '').trim().slice(0, 500);
  if (!q) return res.status(400).json({error: 'Type a question.'});

  const rules = 'You are a manganese research agent. For a district question, give a plain-text report with these headings: Reported reserves and resources (figure, year, source), Known mines, Geology, Satellite clues to check, Limitations, Next steps. Never invent figures. If none is found, say so, and label state figures as state figures. Satellite clues do not prove manganese. If no district is named, ask for it. Keep under 300 words.';

  const ask = search => fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY},
    body: JSON.stringify({
      systemInstruction: {parts: [{text: rules}]},
      contents: [{role: 'user', parts: [{text: q}]}],
      ...(search && {tools: [{google_search: {}}]})
    })
  });

  try {
    let r = await ask(true);
    if (!r.ok) r = await ask(false);
    const d = await r.json();
    const c = d.candidates?.[0];
    let answer = (c?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    if (!answer) {
      console.error(r.status, d.error?.message);
      return res.status(502).json({error: 'The AI is busy. Try again later.'});
    }
    const sources = [...new Set((c.groundingMetadata?.groundingChunks || []).map(g => g.web?.title).filter(Boolean))];
    answer += sources.length ? '\n\nSources: ' + sources.join(', ') : '\n\nNo web sources were used, so verify these facts.';
    res.status(200).json({answer});
  } catch (e) {
    console.error(e.message);
    res.status(502).json({error: 'Could not reach the AI. Try again.'});
  }
};
module.exports.config = {maxDuration: 60};
