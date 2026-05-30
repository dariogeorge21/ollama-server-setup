const express = require('express');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();
const app = express();
const PORT = 3000;

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// API endpoint to pass the .env URL to the frontend
app.get('/api/config', (req, res) => {
    res.json({ ollamaUrl: process.env.OLLAMA_URL || 'http://127.0.0.1:11434' });
});

app.listen(PORT, () => {
    console.log(`Client UI running at http://localhost:${PORT}`);
});
