let ollamaUrl = '';
let currentImageBase64 = null;
let chatContext = []; 

const elements = {
    modelSelect: document.getElementById('model-select'),
    systemPrompt: document.getElementById('system-prompt'),
    thinkingToggle: document.getElementById('thinking-toggle'),
    chatHistory: document.getElementById('chat-history'),
    messageInput: document.getElementById('message-input'),
    sendBtn: document.getElementById('send-btn'),
    fileUpload: document.getElementById('file-upload'),
    filePreview: document.getElementById('file-preview')
};

// 1. Fetch Config & Models
async function init() {
    try {
        const configRes = await fetch('/api/config');
        const config = await configRes.json();
        ollamaUrl = config.ollamaUrl;
        await fetchModels();
    } catch (err) {
        addMessage('system', 'Error connecting to client server configuration.');
    }
}

async function fetchModels() {
    try {
        const res = await fetch(`${ollamaUrl}/api/tags`);
        const data = await res.json();
        elements.modelSelect.innerHTML = data.models.map(m => `<option value="${m.name}">${m.name}</option>`).join('');
    } catch (err) {
        elements.modelSelect.innerHTML = `<option value="">Failed to load models (Check CORS)</option>`;
        addMessage('system', `Could not connect to Ollama at ${ollamaUrl}. Did you configure OLLAMA_ORIGINS="*"?`);
    }
}

// 2. Handle File Uploads (Images for Vision Models)
elements.fileUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            currentImageBase64 = e.target.result.split(',')[1]; // Get base64 string
            elements.filePreview.innerHTML = `<img src="${e.target.result}" alt="Preview" onclick="this.parentElement.innerHTML=''; currentImageBase64=null;">`;
        };
        reader.readAsDataURL(file);
    }
});

// 3. Handle Chat Submission
async function sendMessage() {
    const text = elements.messageInput.value.trim();
    if (!text) return;

    const model = elements.modelSelect.value;
    if (!model) return alert('Please select a model.');

    // Prepare message
    const userMessage = { role: 'user', content: text };
    if (currentImageBase64) {
        userMessage.images = [currentImageBase64];
    }

    addMessage('user', text);
    elements.messageInput.value = '';
    elements.filePreview.innerHTML = '';
    currentImageBase64 = null;

    // Build context payload
    const messages = [];
    const systemText = elements.systemPrompt.value.trim();
    if (systemText) messages.push({ role: 'system', content: systemText });
    
    chatContext.push(userMessage);
    messages.push(...chatContext);

    // Prompt modification for Reasoning models (if toggle enabled)
    if (elements.thinkingToggle.checked) {
        userMessage.content = "Please think step-by-step and output your reasoning inside <think></think> tags before answering. " + userMessage.content;
    }

    const assistantMsgDiv = addMessage('assistant', '');
    let assistantFullText = '';

    try {
        const response = await fetch(`${ollamaUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, messages, stream: true })
        });

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split('\n').filter(line => line.trim() !== '');

            for (const line of lines) {
                const data = JSON.parse(line);
                if (data.message && data.message.content) {
                    assistantFullText += data.message.content;
                    updateAssistantMessage(assistantMsgDiv, assistantFullText);
                    elements.chatHistory.scrollTop = elements.chatHistory.scrollHeight;
                }
            }
        }
        chatContext.push({ role: 'assistant', content: assistantFullText });

    } catch (err) {
        updateAssistantMessage(assistantMsgDiv, `Error: ${err.message}`);
    }
}

// 4. UI Helpers
function addMessage(role, text) {
    const div = document.createElement('div');
    div.className = `message ${role}`;
    
    const textSpan = document.createElement('span');
    textSpan.className = 'msg-text';
    textSpan.textContent = text;
    div.appendChild(textSpan);

    if (role === 'assistant') {
        const copyBtn = document.createElement('button');
        copyBtn.innerHTML = '📋';
        copyBtn.className = 'copy-btn';
        copyBtn.title = 'Copy response';
        copyBtn.onclick = () => navigator.clipboard.writeText(textSpan.textContent).then(() => {
            copyBtn.innerHTML = '✅';
            setTimeout(() => copyBtn.innerHTML = '📋', 2000);
        });
        div.appendChild(copyBtn);
    }

    elements.chatHistory.appendChild(div);
    elements.chatHistory.scrollTop = elements.chatHistory.scrollHeight;
    return textSpan;
}

function updateAssistantMessage(spanElement, text) {
    // Basic <think> tag styling
    let formattedText = text;
    if (text.includes('<think>')) {
        formattedText = text.replace(/<think>([\s\S]*?)<\/think>/g, '<div class="thinking-indicator">🤔 Thinking...<br>$1</div>');
    } else if (text.includes('<think>') && !text.includes('</think>')) {
         formattedText = text.replace(/<think>([\s\S]*?)$/, '<div class="thinking-indicator">🤔 Thinking...<br>$1</div>');
    }
    spanElement.innerHTML = formattedText; // Using innerHTML for basic think tag rendering, note: sanitize in prod
    spanElement.parentElement.querySelector('.copy-btn').onclick = () => navigator.clipboard.writeText(text);
}

// Event Listeners
elements.sendBtn.addEventListener('click', sendMessage);
elements.messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

init();
