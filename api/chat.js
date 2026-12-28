module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({error: 'Use POST'});
  const q = String((req.body && req.body.q) || '').trim().slice(0, 500);
  if (!q) return res.status(400).json({error: 'Type a question.'});
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY},
      body: JSON.stringify({
        systemInstruction: {parts: [{text: 'You help a student project on finding manganese with satellite data and AI. Answer in simple language, under 150 words. Say when unsure. You have no live web search and cannot see the map. Satellite clues never prove manganese or measure reserves.'}]},
        contents: [{role: 'user', parts: [{text: q}]}]
      })
    });
    const d = await r.json();
    const parts = d.candidates?.[0]?.content?.parts || [];
    const answer = parts.filter(p => !p.thought).map(p => p.text || '').join('');
    if (!r.ok || !answer) {
      console.error(r.status, d.error?.message);
      return res.status(502).json({error: 'The AI is busy or not set up. Try again later.'});
    }
    res.status(200).json({answer});
  } catch (e) {
    console.error(e.message);
    res.status(502).json({error: 'Could not reach the AI. Try again.'});
  }
};
