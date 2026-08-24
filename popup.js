document.addEventListener('DOMContentLoaded', () => {
  const promptInput = document.getElementById('promptInput');
  const outputDiv = document.getElementById('output');
  const sendBtn = document.getElementById('sendBtn');
  const stopBtn = document.getElementById('stopBtn');
  const copyBtn = document.getElementById('copyBtn');
  const regenerateBtn = document.getElementById('regenerateBtn');
  const minimizeBtn = document.getElementById('minimizeBtn');
  const collapsedSidebar = document.getElementById('collapsedSidebar');
  const sidebarExpandBtn = document.getElementById('sidebarExpandBtn');
  const sidebarNewChatBtn = document.getElementById('sidebarNewChatBtn');
  const sidebarHistoryBtn = document.getElementById('sidebarHistoryBtn');
  const newChatBtn = document.getElementById('newChatBtn');
  const toggleHistoryBtn = document.getElementById('toggleHistoryBtn');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const activeView = document.getElementById('activeView');
  const historyView = document.getElementById('historyView');
  const historyBtnText = document.getElementById('historyBtnText');
  const charCountSpan = document.getElementById('charCount');
  const inputContainer = document.getElementById('inputContainer');
  const chatPlaceholder = document.getElementById('chatPlaceholder');
  const mainContainer = document.getElementById('mainContainer');
  const extensionBody = document.getElementById('extensionBody');
  const expandBtn = document.getElementById('expandBtn'); // <-- THIS LINE WAS ADDED TO PREVENT THE CRASH

  // Safely check if Chrome extension APIs are available
  const isExtensionContext = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage;
  const isStorageAvailable = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  let isHistoryOpen = false;
  let isGenerating = false;
  let lastPrompt = "";
  let currentRequestTimeout = null;
  let activeThread = [];

  // Initialize Thread & History
  loadActiveThread();
  renderHistory();

  // Character Counter
  if (promptInput && charCountSpan) {
    promptInput.addEventListener('input', () => {
      const len = promptInput.value.length;
      charCountSpan.textContent = `${len} character${len !== 1 ? 's' : ''}`;
    });
  }

  // Suggestion Pills Handler
  const pills = document.querySelectorAll('.pill-btn');
  pills.forEach(pill => {
    pill.addEventListener('click', () => {
      if (isGenerating) return;
      const promptText = pill.innerText.trim();
      let textToSend = "";
      if (promptText === "Summarize Page") {
        textToSend = "Summarize the key points of this page in a concise bulleted list.";
      } else if (promptText === "Key Takeaways") {
        textToSend = "What are the 3 most important takeaways from this page?";
      } else if (promptText === "Explain Page") {
        textToSend = "Provide a brief explanation of the page's main topic as if I am a beginner.";
      } else {
        textToSend = promptText;
      }
      
      if (promptInput) {
        promptInput.value = textToSend;
        if (charCountSpan) charCountSpan.textContent = `${textToSend.length} characters`;
        handleSend();
      }
    });
  });

  // Minimize — show floating button on page, close side panel completely
  if (minimizeBtn) {
    minimizeBtn.addEventListener('click', () => {
      if (isExtensionContext) {
        chrome.runtime.sendMessage({ action: 'SHOW_FAB' }, () => {
          window.close(); // Close the side panel entirely
        });
      }
    });
  }

  // Expand from sidebar strip (kept for safety)
  if (sidebarExpandBtn && mainContainer && collapsedSidebar) {
    sidebarExpandBtn.addEventListener('click', () => {
      mainContainer.classList.remove('hidden');
      collapsedSidebar.classList.add('hidden');
      document.body.classList.add('is-expanded');
    });
  }

  // Sidebar Shortcut: New Chat
  if (sidebarNewChatBtn && sidebarExpandBtn) {
    sidebarNewChatBtn.addEventListener('click', () => {
      // Trigger expansion
      sidebarExpandBtn.click();
      // Clear thread
      if (newChatBtn) newChatBtn.click();
    });
  }

  // Sidebar Shortcut: History Log
  if (sidebarHistoryBtn && sidebarExpandBtn && toggleHistoryBtn) {
    sidebarHistoryBtn.addEventListener('click', () => {
      // Trigger expansion
      sidebarExpandBtn.click();
      // Open history if not already open
      if (!isHistoryOpen) {
        toggleHistoryBtn.click();
      }
    });
  }

  // Expand to Side Panel
  if (expandBtn) {
    expandBtn.addEventListener('click', () => {
      if (isExtensionContext) {
        chrome.runtime.sendMessage({ action: "OPEN_SIDE_PANEL" }, () => {
          window.close();
        });
      } else {
        alert("Side Panel is only available when running as a Chrome Extension.");
      }
    });
  }

  // New Chat Click
  if (newChatBtn) {
    newChatBtn.addEventListener('click', () => {
      if (isGenerating) return;
      activeThread = [];
      saveActiveThread();
      renderThread();
      lastPrompt = "";
      regenerateBtn.classList.add('hidden');
      copyBtn.classList.add('hidden');
    });
  }

  // Toggle History View
  if (toggleHistoryBtn) {
    toggleHistoryBtn.addEventListener('click', () => {
      isHistoryOpen = !isHistoryOpen;
      if (isHistoryOpen) {
        activeView.classList.add('hidden');
        historyView.classList.remove('hidden');
        historyBtnText.textContent = "Console";
        renderHistory();
      } else {
        historyView.classList.add('hidden');
        activeView.classList.remove('hidden');
        historyBtnText.textContent = "History";
      }
    });
  }

  // Keyboard shortcut: Enter to send, Shift + Enter for newline
  if (promptInput) {
    promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!isGenerating) {
          handleSend();
        }
      }
    });
  }

  // Send Prompt Handler
  if (sendBtn) {
    sendBtn.addEventListener('click', () => {
      if (!isGenerating) handleSend();
    });
  }

  // Stop/Cancel Generation Handler
  if (stopBtn) {
    stopBtn.addEventListener('click', handleStop);
  }

  // Regenerate last prompt
  if (regenerateBtn) {
    regenerateBtn.addEventListener('click', () => {
      if (lastPrompt && !isGenerating) {
        promptInput.value = lastPrompt;
        handleSend();
      }
    });
  }

  // Copy last assistant response
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const assistantMsgs = activeThread.filter(m => m.role === 'assistant');
      if (assistantMsgs.length === 0) return;
      const lastResponseText = assistantMsgs[assistantMsgs.length - 1].text;
      
      navigator.clipboard.writeText(lastResponseText).then(() => {
        copyBtn.innerHTML = '<i class="fa-solid fa-check text-brand-accent"></i> Copied!';
        copyBtn.classList.add('border-brand-accent/50');
        setTimeout(() => {
          copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy';
          copyBtn.classList.remove('border-brand-accent/50');
        }, 2000);
      });
    });
  }

  function setGeneratingState(generating) {
    isGenerating = generating;
    if (generating) {
      sendBtn.classList.add('hidden');
      stopBtn.classList.remove('hidden');
      promptInput.disabled = true;
      promptInput.classList.add('opacity-50');
      inputContainer.classList.add('opacity-75');
      regenerateBtn.classList.add('hidden');
      pills.forEach(p => p.classList.add('opacity-40', 'pointer-events-none'));
    } else {
      sendBtn.classList.remove('hidden');
      stopBtn.classList.add('hidden');
      promptInput.disabled = false;
      promptInput.classList.remove('opacity-50');
      inputContainer.classList.remove('opacity-75');
      pills.forEach(p => p.classList.remove('opacity-40', 'pointer-events-none'));
      if (lastPrompt) {
        regenerateBtn.classList.remove('hidden');
      }
    }
  }

  function handleStop() {
    if (!isGenerating) return;
    
    // Clear timeouts/cancel listeners
    if (currentRequestTimeout) {
      clearTimeout(currentRequestTimeout);
      currentRequestTimeout = null;
    }
    
    setGeneratingState(false);
    
    // Remove loading block
    const loadingBlock = document.getElementById('loadingBlock');
    if (loadingBlock) loadingBlock.remove();

    // Add cancellation note to thread
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    activeThread.push({ role: 'assistant', text: '_Generation cancelled by user._', time });
    saveActiveThread();
    renderThread();
  }

  function handleSend() {
    const text = promptInput.value.trim();
    if (!text) return;

    lastPrompt = text;
    // Clear input and count
    promptInput.value = '';
    if (charCountSpan) charCountSpan.textContent = '0 characters';

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // Push User message and render immediately
    activeThread.push({ role: 'user', text, time });
    saveActiveThread();
    renderThread();

    setGeneratingState(true);

    // Append temporary loading block
    appendLoadingBlock();

    let responseReceived = false;

    if (isExtensionContext) {
      try {
        chrome.runtime.sendMessage({ action: "RUN_AGENT", prompt: text }, (response) => {
          if (!isGenerating) return; // User stopped the generation before response returned
          responseReceived = true;
          setGeneratingState(false);

          // Remove loading block
          const loadingBlock = document.getElementById('loadingBlock');
          if (loadingBlock) loadingBlock.remove();

          if (chrome.runtime.lastError) {
            const errTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            activeThread.push({ role: 'assistant', text: 'Extension context invalidated. Please reload the extension and active tab.', time: errTime });
            saveActiveThread();
            renderThread();
            return;
          }
          if (response && response.status) {
            const respTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            activeThread.push({ role: 'assistant', text: response.status, time: respTime });
            saveActiveThread();
            renderThread();
            saveToHistoryLog(text, response.status);
          } else {
            const respTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            activeThread.push({ role: 'assistant', text: 'Error communicating with agent.', time: respTime });
            saveActiveThread();
            renderThread();
          }
        });

        // Set safety cleanup timeout
        currentRequestTimeout = setTimeout(() => {
          if (!responseReceived && isGenerating) {
            handleStop();
            const errTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            activeThread.push({ role: 'assistant', text: 'Request timed out. The model took too long to respond.', time: errTime });
            saveActiveThread();
            renderThread();
          }
        }, 30000); // 30 second timeout

      } catch (err) {
        setGeneratingState(false);
        const loadingBlock = document.getElementById('loadingBlock');
        if (loadingBlock) loadingBlock.remove();
        
        const errTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        activeThread.push({ role: 'assistant', text: `System error: ${err.message}`, time: errTime });
        saveActiveThread();
        renderThread();
      }
    } else {
      // Mock response for web testing/development
      currentRequestTimeout = setTimeout(() => {
        if (!isGenerating) return;
        setGeneratingState(false);
        const loadingBlock = document.getElementById('loadingBlock');
        if (loadingBlock) loadingBlock.remove();

        const respTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const mockResponse = `This is a **mock response** because you are viewing this page in a regular browser tab instead of the Chrome Extension container.\n\n### Markdown Preview:\n- **Clean Layout**: Active output panel is on top.\n- **Input**: Docked at the bottom.\n- **Aesthetic**: Premium space-charcoal & indigo theme.`;
        activeThread.push({ role: 'assistant', text: mockResponse, time: respTime });
        saveActiveThread();
        renderThread();
        saveToHistoryLog(text, mockResponse);
      }, 2000);
    }
  }

  function appendLoadingBlock() {
    const loadingHtml = `
      <div id="loadingBlock" class="flex items-start gap-2 max-w-[90%] mr-auto animate-enter">
        <div class="w-5.5 h-5.5 rounded-lg bg-[#1a1c24] border border-[#2e3344] flex-shrink-0 flex items-center justify-center text-brand-accent text-[9px] mt-0.5">
          <i class="fa-solid fa-circle-notch fa-spin"></i>
        </div>
        <div class="flex flex-col space-y-1">
          <div class="bg-[#13151f]/50 border border-[#232735]/40 text-brand-accent/80 px-3.5 py-2 rounded-2xl rounded-tl-sm text-xs animate-pulse">
            Analyzing page & crafting response...
          </div>
        </div>
      </div>
    `;
    outputDiv.insertAdjacentHTML('beforeend', loadingHtml);
    outputDiv.scrollTop = outputDiv.scrollHeight;
  }

  function loadActiveThread() {
    if (isStorageAvailable) {
      chrome.storage.local.get(['active_chat_thread'], (result) => {
        activeThread = result.active_chat_thread || [];
        renderThread();
      });
    } else {
      activeThread = JSON.parse(localStorage.getItem('active_chat_thread') || '[]');
      renderThread();
    }
  }

  function saveActiveThread() {
    if (isStorageAvailable) {
      chrome.storage.local.set({ active_chat_thread: activeThread });
    } else {
      localStorage.setItem('active_chat_thread', JSON.stringify(activeThread));
    }
  }

  function renderThread() {
    if (activeThread.length === 0) {
      outputDiv.innerHTML = '';
      outputDiv.appendChild(chatPlaceholder);
      copyBtn.classList.add('hidden');
      regenerateBtn.classList.add('hidden');
      return;
    }

    if (chatPlaceholder && chatPlaceholder.parentNode === outputDiv) {
      chatPlaceholder.remove();
    }

    const htmlContent = activeThread.map(msg => {
      if (msg.role === 'user') {
        return `
          <div class="flex flex-col items-end space-y-1 max-w-[85%] ml-auto animate-enter flex-shrink-0">
            <div class="bg-brand-accent/15 border border-brand-accent/25 text-[#e2e8f0] px-3.5 py-2 rounded-2xl rounded-tr-sm text-xs leading-relaxed">
              ${escapeHtml(msg.text)}
            </div>
            <span class="text-[8px] text-[#64748b] mr-1">${msg.time}</span>
          </div>
        `;
      } else {
        return `
          <div class="flex items-start gap-2 max-w-[90%] mr-auto animate-enter flex-shrink-0">
            <div class="w-5.5 h-5.5 rounded-lg bg-[#1a1c24] border border-[#2e3344] flex-shrink-0 flex items-center justify-center text-brand-accent text-[9px] mt-0.5">
              <i class="fa-solid fa-sparkles"></i>
            </div>
            <div class="flex flex-col space-y-1 min-w-0">
              <div class="markdown-content bg-[#13151f]/50 border border-[#232735]/40 text-[#cbd5e1] px-3 py-2 rounded-2xl rounded-tl-sm text-xs leading-relaxed">
                ${parseMarkdown(msg.text)}
              </div>
              <span class="text-[8px] text-[#64748b] ml-1">${msg.time}</span>
            </div>
          </div>
        `;
      }
    }).join('');

    outputDiv.innerHTML = htmlContent;
    outputDiv.scrollTop = outputDiv.scrollHeight;

    // Show action buttons if there is an assistant response
    const hasAssistantResp = activeThread.some(m => m.role === 'assistant');
    if (hasAssistantResp) {
      copyBtn.classList.remove('hidden');
      if (lastPrompt) regenerateBtn.classList.remove('hidden');
    } else {
      copyBtn.classList.add('hidden');
      regenerateBtn.classList.add('hidden');
    }
  }

  // Clear History
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', () => {
      if (isStorageAvailable) {
        chrome.storage.local.remove(['agent_history'], () => {
          renderHistory();
        });
      } else {
        localStorage.removeItem('agent_history');
        renderHistory();
      }
    });
  }

  // Save interaction to history log dashboard
  function saveToHistoryLog(prompt, response) {
    if (isStorageAvailable) {
      chrome.storage.local.get(['agent_history'], (result) => {
        let history = result.agent_history || [];
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        history.unshift({ prompt, response, time });
        if (history.length > 20) history.pop();
        chrome.storage.local.set({ agent_history: history });
      });
    } else {
      let history = JSON.parse(localStorage.getItem('agent_history') || '[]');
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      history.unshift({ prompt, response, time });
      if (history.length > 20) history.pop();
      localStorage.setItem('agent_history', JSON.stringify(history));
    }
  }

  function renderHistory() {
    const historyList = document.getElementById('historyList');
    if (!historyList) return;

    const renderItems = (history) => {
      if (history.length === 0) {
        historyList.innerHTML = `
          <div class="flex flex-col items-center justify-center py-10 text-center space-y-2">
            <i class="fa-solid fa-ghost text-[#2e3344] text-lg"></i>
            <p class="text-xs text-[#64748b] italic">No past interactions recorded yet.</p>
          </div>
        `;
        return;
      }

      historyList.innerHTML = history.map((item) => `
        <div class="p-3 bg-[#0b0c10]/60 border border-[#232735]/60 rounded-xl space-y-1.5 hover:border-[#3b3f54] transition-colors duration-150">
          <div class="flex items-center justify-between text-[9px] text-[#64748b]">
            <span class="font-medium text-brand-accent truncate max-w-[190px]">Q: ${escapeHtml(item.prompt)}</span>
            <span class="font-light">${item.time}</span>
          </div>
          <div class="text-xs text-[#cbd5e1] line-clamp-3 leading-relaxed">${escapeHtml(item.response)}</div>
        </div>
      `).join('');
    };

    if (isStorageAvailable) {
      chrome.storage.local.get(['agent_history'], (result) => {
        renderItems(result.agent_history || []);
      });
    } else {
      renderItems(JSON.parse(localStorage.getItem('agent_history') || '[]'));
    }
  }
});

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function parseMarkdown(text) {
  if (!text) return "";
  
  let blocks = text.split(/\n\n+/);
  let htmlBlocks = blocks.map(block => {
    block = block.trim();
    if (!block) return "";
    
    // Code block
    if (block.startsWith("```")) {
      const lines = block.split("\n");
      const codeLines = lines.slice(1, lines[lines.length - 1].startsWith("```") ? -1 : undefined);
      const code = codeLines.join("\n")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      return `<pre><code>${code}</code></pre>`;
    }
    
    // List detection
    const lines = block.split("\n");
    const isUnordered = lines.every(line => /^\s*[-*+]\s+/.test(line));
    const isOrdered = lines.every(line => /^\s*\d+\s*\.\s+/.test(line));
    
    if (isUnordered) {
      const listItems = lines.map(line => {
        const content = line.replace(/^\s*[-*+]\s+/, "");
        return `<li>${inlineMarkdown(content)}</li>`;
      }).join("");
      return `<ul>${listItems}</ul>`;
    }
    
    if (isOrdered) {
      const listItems = lines.map(line => {
        const content = line.replace(/^\s*\d+\s*\.\s+/, "");
        return `<li>${inlineMarkdown(content)}</li>`;
      }).join("");
      return `<ol>${listItems}</ol>`;
    }
    
    // Default paragraph
    return `<p>${inlineMarkdown(block)}</p>`;
  });
  
  return htmlBlocks.join("\n");
}

function inlineMarkdown(text) {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  
  // Bold
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  
  return html;
}