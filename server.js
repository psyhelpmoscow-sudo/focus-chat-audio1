import express from 'express';
import fs from 'fs';

const app = express();
const PORT = process.env.PORT || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

app.use(express.json({ limit: '2mb' }));
app.use(express.static('.'));

function loadSystemPrompt() {
  try { return fs.readFileSync('./system_prompt.txt', 'utf-8'); }
  catch { return 'Ты — вежливый ассистент. Отвечай кратко и по существу.'; }
}

// Создаём сессию МИНИМАЛЬНО: только model + instructions.
// Остальные параметры зададим через session.update уже после открытия DataChannel.
app.get('/api/ephemeral', async (req, res) => {
  try {
    if (!OPENAI_API_KEY) return res.status(500).json({ error: 'OPENAI_API_KEY is missing' });
    const instructions = loadSystemPrompt();
    const model = process.env.REALTIME_MODEL || 'gpt-4o-realtime-preview';

    const r = await fetch('https://api.openai.com/v1/realtime/sessions', {
      method:'POST',
      headers:{
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
        'OpenAI-Beta':'realtime=v1'
      },
      body: JSON.stringify({ model, instructions })
    });

    const text = await r.text();
    if (!r.ok) return res.status(500).json({ error: text });
    const data = JSON.parse(text);
    const token = data?.client_secret?.value || data?.secret || data?.token;
    if (!token) return res.status(500).json({ error: 'No token in response' });
    res.json({ token, model });
  } catch(e){ res.status(500).json({ error: e.message }); }
});

// RAW logs endpoint (не меняем)
const RAW_LOG_PATH = './raw_logs.txt';
app.post('/api/raw-logs', (req,res) => {
  try {
    const lines = req.body?.lines;
    if (!Array.isArray(lines)) return res.status(400).send('bad payload');
    fs.appendFileSync(RAW_LOG_PATH, lines.join('\n') + '\n','utf-8');
    res.json({ ok:true, written: lines.length });
  } catch(e){ res.status(500).json({ error: e.message }); }
});

app.listen(PORT, ()=> console.log(`Server listening at http://localhost:${PORT}`));
