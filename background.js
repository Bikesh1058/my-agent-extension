// REPLACE WITH PLACEHOLDER - Do not put your real key here!
const GEMINI_API_KEY = "YOUR_API_KEY_HERE";

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "OPEN_SIDE_PANEL") {
    chrome.windows.getCurrent((window) => {
      chrome.sidePanel.open({ windowId: window.id }, () => {
        // Tell the content script on active tab to hide the FAB
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, { action: 'HIDE_FAB' });
          }
        });
        sendResponse({ success: true });
      });
    });
    return true;
  }

  if (request.action === "SHOW_FAB") {
    // Relay SHOW_FAB to the active tab's content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'SHOW_FAB' });
      }
      sendResponse({ success: true });
    });
    return true;
  }

  if (request.action === "RUN_AGENT") {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (!tabs[0]) {
        sendResponse({ status: "Error: No active tab found." });
        return;
      }

      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId: tabs[0].id },
          func: () => ({
            title: document.title,
            url: window.location.href,
            text: document.body.innerText.slice(0, 15000)
          })
        });

        const pageData = results[0].result;

        const enhancedPrompt = `
You are a helpful browser extension assistant. 
The user is currently viewing this webpage:
- Title: ${pageData.title}
- URL: ${pageData.url}

Webpage Content Preview:
${pageData.text}

User Request: ${request.prompt}
        `.trim();

        const reply = await callGeminiAPI(enhancedPrompt);
        sendResponse({ status: reply });

      } catch (err) {
        sendResponse({ status: `${err.message}` });
      }
    });

    return true; 
  }
});

async function callGeminiAPI(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: prompt }]
      }]
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error("Google API Error Details:", errorBody);
    throw new Error(`API Error (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}