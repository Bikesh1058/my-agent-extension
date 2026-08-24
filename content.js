// Content script - injected into every page
// Shows a floating toggle button when the side panel is minimized

(function () {
  // Prevent double injection
  if (document.getElementById('ai-agent-fab')) return;

  const fab = document.createElement('button');
  fab.id = 'ai-agent-fab';
  fab.title = 'Open AI Agent Console';
  fab.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 2L13.09 8.26L19 6L15.45 11.05L21 12L15.45 12.95L19 18L13.09 15.74L12 22L10.91 15.74L5 18L8.55 12.95L3 12L8.55 11.05L5 6L10.91 8.26L12 2Z" 
        fill="#a5b4fc" stroke="#6366f1" stroke-width="0.5"/>
    </svg>
  `;

  Object.assign(fab.style, {
    position: 'fixed',
    top: '50%',
    right: '0px',
    transform: 'translateY(-50%)',
    zIndex: '2147483647',
    width: '32px',
    height: '56px',
    background: '#151720',
    border: '1px solid #2e3344',
    borderRight: 'none',
    borderRadius: '10px 0 0 10px',
    cursor: 'pointer',
    display: 'none',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '-4px 0 20px rgba(0,0,0,0.4)',
    transition: 'background 0.15s, transform 0.15s',
    padding: '0',
    outline: 'none',
  });

  fab.addEventListener('mouseenter', () => {
    fab.style.background = '#1e2130';
    fab.style.transform = 'translateY(-50%) translateX(-2px)';
  });
  fab.addEventListener('mouseleave', () => {
    fab.style.background = '#151720';
    fab.style.transform = 'translateY(-50%)';
  });

  fab.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'OPEN_SIDE_PANEL' }, () => {
      fab.style.display = 'none';
    });
  });

  document.body.appendChild(fab);

  // Listen for messages from the extension to show/hide
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'SHOW_FAB') {
      fab.style.display = 'flex';
    }
    if (message.action === 'HIDE_FAB') {
      fab.style.display = 'none';
    }
  });
})();
