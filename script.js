// State management
let requestHistory = JSON.parse(localStorage.getItem('apiRequestHistory') || '[]');

// DOM Elements
const methodSelect = document.getElementById('method');
const urlInput = document.getElementById('url');
const sendBtn = document.getElementById('sendBtn');
const headersContainer = document.getElementById('headers-container');
const paramsContainer = document.getElementById('params-container');
const bodyInput = document.getElementById('body-input');
const responseBody = document.getElementById('response-body');
const responseHeaders = document.getElementById('response-headers');
const statusDiv = document.getElementById('status');
const historyList = document.getElementById('history-list');

// Tab functionality
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tabName = btn.dataset.tab;
        
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Update tab content
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.getElementById(`${tabName}-tab`).classList.add('active');
    });
});

// Response tab functionality
document.querySelectorAll('.response-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tabName = btn.dataset.responseTab;
        
        document.querySelectorAll('.response-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        responseBody.classList.remove('active');
        responseHeaders.classList.remove('active');
        document.getElementById(`response-${tabName}`).classList.add('active');
    });
});

// Add header row
document.getElementById('add-header').addEventListener('click', () => {
    addKeyValueRow(headersContainer);
});

// Add param row
document.getElementById('add-param').addEventListener('click', () => {
    addKeyValueRow(paramsContainer);
});

function addKeyValueRow(container) {
    const row = document.createElement('div');
    row.className = 'key-value-row';
    row.innerHTML = `
        <input type="text" class="key-input" placeholder="Key">
        <input type="text" class="value-input" placeholder="Value">
        <button class="remove-btn">×</button>
    `;
    
    row.querySelector('.remove-btn').addEventListener('click', () => {
        row.remove();
    });
    
    container.appendChild(row);
}

// Remove existing rows
document.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        btn.closest('.key-value-row').remove();
    });
});

// Send request
sendBtn.addEventListener('click', sendRequest);

// Allow Enter key to send (Ctrl+Enter)
urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
        sendRequest();
    }
});

async function sendRequest() {
    const method = methodSelect.value;
    let url = urlInput.value.trim();
    
    if (!url) {
        alert('Please enter a URL');
        return;
    }
    
    // Add protocol if missing
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url;
        urlInput.value = url;
    }
    
    // Build query parameters
    const params = getKeyValuePairs(paramsContainer);
    if (Object.keys(params).length > 0) {
        const urlObj = new URL(url);
        Object.entries(params).forEach(([key, value]) => {
            if (key && value) {
                urlObj.searchParams.append(key, value);
            }
        });
        url = urlObj.toString();
    }
    
    // Build headers
    const headers = getKeyValuePairs(headersContainer);
    
    // Build request options
    const options = {
        method: method,
        headers: headers
    };
    
    // Add body for methods that support it
    if (['POST', 'PUT', 'PATCH'].includes(method)) {
        const bodyFormat = document.querySelector('input[name="body-format"]:checked').value;
        
        if (bodyFormat === 'json') {
            try {
                const bodyText = bodyInput.value.trim();
                if (bodyText) {
                    options.body = JSON.stringify(JSON.parse(bodyText));
                    if (!headers['Content-Type']) {
                        options.headers['Content-Type'] = 'application/json';
                    }
                }
            } catch (e) {
                alert('Invalid JSON in body');
                return;
            }
        } else if (bodyFormat === 'text') {
            options.body = bodyInput.value;
        } else if (bodyFormat === 'form') {
            const formData = new FormData();
            const formPairs = bodyInput.value.split('\n').map(line => line.split('='));
            formPairs.forEach(([key, value]) => {
                if (key && value) {
                    formData.append(key.trim(), value.trim());
                }
            });
            options.body = formData;
            // Don't set Content-Type for FormData, browser will set it with boundary
            delete options.headers['Content-Type'];
        }
    }
    
    // Update UI
    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending...';
    statusDiv.textContent = 'Pending...';
    statusDiv.className = 'response-status pending';
    responseBody.textContent = 'Loading...';
    responseBody.classList.add('active');
    responseHeaders.classList.remove('active');
    
    try {
        const startTime = Date.now();
        const response = await fetch(url, options);
        const endTime = Date.now();
        const duration = endTime - startTime;
        
        // Get response headers
        const responseHeadersObj = {};
        response.headers.forEach((value, key) => {
            responseHeadersObj[key] = value;
        });
        
        // Get response body
        let responseText;
        const contentType = response.headers.get('content-type') || '';
        
        if (contentType.includes('application/json')) {
            try {
                const json = await response.json();
                responseText = JSON.stringify(json, null, 2);
            } catch (e) {
                responseText = await response.text();
            }
        } else {
            responseText = await response.text();
        }
        
        // Display response
        responseBody.textContent = responseText;
        responseHeaders.textContent = JSON.stringify(responseHeadersObj, null, 2);
        
        // Update status
        const statusClass = response.ok ? 'success' : 'error';
        statusDiv.className = `response-status ${statusClass}`;
        statusDiv.textContent = `${response.status} ${response.statusText} (${duration}ms)`;
        
        // Show response body tab
        document.querySelector('.response-tab-btn[data-response-tab="body"]').click();
        
        // Save to history
        saveToHistory({
            method,
            url: urlInput.value.trim(),
            status: response.status,
            statusText: response.statusText,
            duration,
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        statusDiv.className = 'response-status error';
        statusDiv.textContent = `Error: ${error.message}`;
        responseBody.textContent = `Error: ${error.message}\n\n${error.stack || ''}`;
        responseBody.classList.add('active');
        responseHeaders.classList.remove('active');
    } finally {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send Request';
    }
}

function getKeyValuePairs(container) {
    const pairs = {};
    container.querySelectorAll('.key-value-row').forEach(row => {
        const key = row.querySelector('.key-input').value.trim();
        const value = row.querySelector('.value-input').value.trim();
        if (key) {
            pairs[key] = value;
        }
    });
    return pairs;
}

function saveToHistory(request) {
    requestHistory.unshift(request);
    if (requestHistory.length > 50) {
        requestHistory = requestHistory.slice(0, 50);
    }
    localStorage.setItem('apiRequestHistory', JSON.stringify(requestHistory));
    renderHistory();
}

function renderHistory() {
    historyList.innerHTML = '';
    
    if (requestHistory.length === 0) {
        historyList.innerHTML = '<p style="color: #999; text-align: center; padding: 20px;">No request history yet</p>';
        return;
    }
    
    requestHistory.forEach((item, index) => {
        const historyItem = document.createElement('div');
        historyItem.className = 'history-item';
        
        const time = new Date(item.timestamp);
        const timeStr = time.toLocaleString();
        
        historyItem.innerHTML = `
            <div class="history-item-header">
                <span class="history-method ${item.method}">${item.method}</span>
                <span class="history-time">${timeStr}</span>
            </div>
            <div class="history-url">${item.url}</div>
            <div style="margin-top: 5px; font-size: 12px; color: #666;">
                ${item.status} ${item.statusText} • ${item.duration}ms
            </div>
        `;
        
        historyItem.addEventListener('click', () => {
            methodSelect.value = item.method;
            urlInput.value = item.url;
            // Could load more details in a modal or expand view
        });
        
        historyList.appendChild(historyItem);
    });
}

// Initialize
renderHistory();

// Format JSON in body textarea on blur
bodyInput.addEventListener('blur', function() {
    const bodyFormat = document.querySelector('input[name="body-format"]:checked').value;
    if (bodyFormat === 'json' && this.value.trim()) {
        try {
            const parsed = JSON.parse(this.value);
            this.value = JSON.stringify(parsed, null, 2);
        } catch (e) {
            // Invalid JSON, leave as is
        }
    }
});
