// Configuration & API Defaults
const API_KEY = import.meta.env.VITE_HF_TOKEN || "YOUR_TOKEN";
const TEXT_MODEL_URL = "https://router.huggingface.co/v1/chat/completions";
const IMAGE_MODEL_URL = "https://router.huggingface.co/nscale/v1/images/generations";

// DOM Elements
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const hamburgerBtn = document.getElementById("hamburgerBtn");
const closeSidebarBtn = document.getElementById("closeSidebarBtn");

const chatHistoryEl = document.getElementById("chatHistory");
const welcomeScreen = document.getElementById("welcomeScreen");
const userInput = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");

const textModeBtn = document.getElementById("textModeBtn");
const imageModeBtn = document.getElementById("imageModeBtn");
const modeIndicator = document.getElementById("modeIndicator");

const clearChatBtn = document.getElementById("clearChatBtn");
const newChatBtns = document.querySelectorAll("#newChatBtn, #mobileNewChatBtn");
const themeToggleBtn = document.getElementById("themeToggleBtn");

const toastContainer = document.getElementById("toastContainer");
const imageModal = document.getElementById("imageModal");
const expandedImg = document.getElementById("expandedImg");
const closeModalBtn = document.getElementById("closeModalBtn");
const downloadModalBtn = document.getElementById("downloadModalBtn");

// Application State
let apiMode = "text"; 
let isWaitingForResponse = false;
let messages = []; 

// Setup / Initialization
document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    loadChatHistory();
    lucide.createIcons();
});

/* =======================================
   UX & THEME LOGIC
   ======================================= */
function initTheme() {
    const savedTheme = localStorage.getItem("luminaTheme") || "dark";
    setTheme(savedTheme);
}

function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("luminaTheme", theme);
    
    const darkIcon = themeToggleBtn.querySelector(".dark-icon");
    const lightIcon = themeToggleBtn.querySelector(".light-icon");
    const themeText = themeToggleBtn.querySelector(".theme-text");
    
    if (theme === "light") {
        darkIcon.classList.add("hidden");
        lightIcon.classList.remove("hidden");
        themeText.innerText = "Light Mode";
    } else {
        lightIcon.classList.add("hidden");
        darkIcon.classList.remove("hidden");
        themeText.innerText = "Dark Mode";
    }
}

themeToggleBtn.addEventListener("click", () => {
    const currentTheme = document.documentElement.getAttribute("data-theme");
    setTheme(currentTheme === "dark" ? "light" : "dark");
});

/* Sidebar Toggle (Mobile) */
function toggleSidebar(show) {
    if (show) {
        sidebar.classList.add("open");
        sidebarOverlay.classList.add("active");
    } else {
        sidebar.classList.remove("open");
        sidebarOverlay.classList.remove("active");
    }
}
hamburgerBtn.addEventListener("click", () => toggleSidebar(true));
closeSidebarBtn.addEventListener("click", () => toggleSidebar(false));
sidebarOverlay.addEventListener("click", () => toggleSidebar(false));

/* Input Auto-resize & Validation */
userInput.addEventListener("input", function() {
    this.style.height = "auto";
    this.style.height = (this.scrollHeight) + "px";
    validateInput();
});

function validateInput() {
    sendBtn.disabled = !userInput.value.trim() || isWaitingForResponse;
}

userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (!sendBtn.disabled) handleSend();
    }
});

/* Mode Switching */
function toggleMode(mode) {
    if (isWaitingForResponse) return;
    apiMode = mode;
    
    if (mode === "text") {
        textModeBtn.classList.add("active");
        imageModeBtn.classList.remove("active");
        modeIndicator.classList.add("hidden");
        userInput.placeholder = "Message Lumina AI...";
    } else {
        imageModeBtn.classList.add("active");
        textModeBtn.classList.remove("active");
        modeIndicator.classList.remove("hidden");
        userInput.placeholder = "Describe an image to generate...";
    }
}
textModeBtn.addEventListener("click", () => toggleMode("text"));
imageModeBtn.addEventListener("click", () => toggleMode("image"));


/* =======================================
   CORE CHAT LOGIC
   ======================================= */
sendBtn.addEventListener("click", handleSend);
clearChatBtn.addEventListener("click", clearCurrentChat);
newChatBtns.forEach(btn => btn.addEventListener("click", clearCurrentChat));

async function handleSend() {
    const text = userInput.value.trim();
    if (!text || isWaitingForResponse) return;

    // UI Reset
    userInput.value = "";
    userInput.style.height = "auto";
    welcomeScreen.style.display = "none";
    sendBtn.disabled = true;
    
    // Add user message to state & DOM
    addMessageToState("user", text, false);
    
    isWaitingForResponse = true;
    const typingId = showTypingIndicator();
    
    try {
        if (apiMode === "text") {
            const responseText = await callTextAPI(text);
            removeElement(typingId);
            addMessageToState("ai", responseText, false);
        } else {
            const blobObj = await callImageAPI(text);
            removeElement(typingId);
            addMessageToState("ai", blobObj, true);
            showToast("Image generated successfully!", "success");
        }
    } catch (error) {
        console.error(error);
        removeElement(typingId);
        showToast(error.message, "error");
        // Do not save error to state history to keep it clean, but render it
        renderMessage("ai", `API Error: ${error.message}`, false, true); 
    } finally {
        isWaitingForResponse = false;
        validateInput();
        userInput.focus();
    }
}

/* =======================================
   API CALLS
   ======================================= */
async function callTextAPI(prompt) {
    const payload = { 
        messages: [{ role: "user", content: prompt }],
        model: "Qwen/Qwen2.5-1.5B-Instruct:featherless-ai"
    };
    
    const response = await fetch(TEXT_MODEL_URL, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${API_KEY}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    if (response.status === 402) {
        throw new Error("Payment Required (402). Please check Hugging Face billing/quotas.");
    }
    if (!response.ok) throw new Error(`API returned ${response.status}`);
    
    const data = await response.json();
    return data.choices?.[0]?.message?.content || "No response generated.";
}

async function callImageAPI(prompt) {
    const payload = { 
        response_format: "b64_json",
        prompt: prompt,
        model: "stabilityai/stable-diffusion-xl-base-1.0"
    };
    
    const response = await fetch(IMAGE_MODEL_URL, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${API_KEY}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    if (response.status === 402) {
        throw new Error("Payment Required (402). Image endpoint requires billing.");
    }
    if (!response.ok) throw new Error(`API returned ${response.status}`);
    
    // Convert JSON array base64 string directly into a usable base64 image sequence URI
    const data = await response.json();
    if (data && data.data && data.data[0] && data.data[0].b64_json) {
        return "data:image/png;base64," + data.data[0].b64_json;
    } else {
        throw new Error("Invalid image format returned from API");
    }
}

/* =======================================
   STATE & DOM RENDERING
   ======================================= */
function addMessageToState(role, content, isImage) {
    const msg = {
        id: "msg-" + Date.now(),
        role,
        content,
        isImage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    messages.push(msg);
    saveChatHistory();
    renderMessage(msg.role, msg.content, msg.isImage, false, msg.id, msg.timestamp);
}

function renderMessage(role, content, isImage, isError = false, id = null, timestamp = null) {
    const msgDiv = document.createElement("div");
    msgDiv.className = `message ${role}`;
    if (id) msgDiv.id = id;
    
    const timeStr = timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    let contentHtml = "";

    if (isImage) {
        contentHtml = `
            <div class="ai-image-wrapper">
                <img src="${content}" alt="Generated Image" onload="scrollToBottom()" onclick="openModal('${content}')" />
                <div class="image-actions">
                    <button class="img-btn" title="Expand" onclick="openModal('${content}')">
                        <i data-lucide="maximize-2"></i>
                    </button>
                    <button class="img-btn" title="Download" onclick="downloadBlobUrl('${content}', 'lumina-img.png')">
                        <i data-lucide="download"></i>
                    </button>
                </div>
            </div>
        `;
    } else {
        const safeText = content.replace(/</g, "&lt;").replace(/>/g, "&gt;");
        contentHtml = `<div class="msg-bubble" style="${isError ? 'color: var(--danger); border-color: var(--danger);' : ''}">
            <p id="${id || 'temp'}-txt">${safeText.replace(/\n/g, '<br/>')}</p>
        </div>`;
    }

    let actionsHtml = "";
    if (role === "ai" && !isImage && !isError) {
        actionsHtml = `
            <div class="message-actions">
                <button class="side-action-btn" onclick="copyText('${id}-txt', this)" title="Copy">
                    <i data-lucide="copy"></i> Copy
                </button>
            </div>
        `;
    }

    msgDiv.innerHTML = `
        <div class="msg-avatar"><i data-lucide="${role === 'user' ? 'user' : 'sparkles'}"></i></div>
        <div class="msg-content-wrapper">
            ${contentHtml}
            <div class="msg-meta">${timeStr}</div>
            ${actionsHtml}
        </div>
    `;

    chatHistoryEl.appendChild(msgDiv);
    lucide.createIcons();
    scrollToBottom();
}

function showTypingIndicator() {
    const id = "typing-" + Date.now();
    const div = document.createElement("div");
    div.className = "message ai";
    div.id = id;
    div.innerHTML = `
        <div class="msg-avatar"><i data-lucide="sparkles"></i></div>
        <div class="msg-content-wrapper">
            <div class="msg-bubble">
                ${apiMode === 'text' 
                    ? `<div class="typing-dots"><div class="bouncing-dot"></div><div class="bouncing-dot"></div><div class="bouncing-dot"></div></div>`
                    : `<div style="display:flex; align-items:center; gap:8px;"><i data-lucide="loader-2" class="bouncing-dot" style="animation: spin 1s linear infinite;"></i> Generating Image...</div>`
                }
            </div>
        </div>
    `;
    chatHistoryEl.appendChild(div);
    lucide.createIcons();
    scrollToBottom();
    return id;
}

function removeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function scrollToBottom() {
    const canvas = document.querySelector('.chat-canvas');
    if (canvas) {
        canvas.scrollTop = canvas.scrollHeight;
        setTimeout(() => { canvas.scrollTop = canvas.scrollHeight; }, 100);
        setTimeout(() => { canvas.scrollTop = canvas.scrollHeight; }, 300);
    }
}

window.copyText = function(targetId, btnEl) {
    const textEl = document.getElementById(targetId);
    if (!textEl) return;
    
    // Replace <br> with newlines
    let textToCopy = textEl.innerHTML.replace(/<br\s*\/?>/gi, '\n');
    // Decode html entities
    const txtArea = document.createElement("textarea");
    txtArea.innerHTML = textToCopy;
    textToCopy = txtArea.value;

    navigator.clipboard.writeText(textToCopy);
    
    const originalIcon = btnEl.innerHTML;
    btnEl.innerHTML = `<i data-lucide="check"></i> Copied`;
    lucide.createIcons();
    setTimeout(() => {
        btnEl.innerHTML = originalIcon;
        lucide.createIcons();
    }, 2000);
};

/* =======================================
   LOCAL STORAGE (PERSISTENCE)
   ======================================= */
function saveChatHistory() {
    // Only save text state for simplicity, blobs can't be stringified easily
    // So we filter out real blob URLs or convert them when saving
    const serializable = messages.filter(m => !m.isImage).slice(-50); // Keep last 50
    localStorage.setItem("luminaChatHistory", JSON.stringify(serializable));
}

function loadChatHistory() {
    const stored = localStorage.getItem("luminaChatHistory");
    if (stored) {
        try {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) {
                welcomeScreen.style.display = "none";
                messages = parsed;
                messages.forEach(m => {
                    renderMessage(m.role, m.content, m.isImage, false, m.id, m.timestamp);
                });
            }
        } catch (e) {
            console.error("Failed to parse local history");
        }
    }
}

function clearCurrentChat() {
    if (isWaitingForResponse) return;
    messages = [];
    localStorage.removeItem("luminaChatHistory");
    chatHistoryEl.innerHTML = "";
    welcomeScreen.style.display = "flex";
    if (window.innerWidth <= 768) toggleSidebar(false);
}

/* =======================================
   TOASTS & MODALS
   ======================================= */
function showToast(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    
    const icon = type === "success" ? "check-circle" : "alert-circle";
    
    toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
    toastContainer.appendChild(toast);
    lucide.createIcons();
    
    setTimeout(() => {
        toast.style.animation = "fadeScale 0.3s reverse forwards";
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

window.openModal = function(src) {
    expandedImg.src = src;
    imageModal.classList.add("active");
    imageModal.classList.remove("hidden");
};

closeModalBtn.addEventListener("click", () => {
    imageModal.classList.remove("active");
});

window.downloadBlobUrl = function(url, filename) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
};

downloadModalBtn.addEventListener("click", () => {
    window.downloadBlobUrl(expandedImg.src, "lumina-generation.png");
});
