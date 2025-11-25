let logEntries = [];
let currentTab = 'text';
let characterPhotos = {}; // Store character photos as base64 strings
let trimSettings = { start: 0, end: 0 }; // Add trim settings

function switchTab(tab) {
    // Update tab buttons
    document.querySelectorAll('.input-tab').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    
    // Update content
    document.querySelectorAll('.input-content').forEach(content => content.classList.remove('active'));
    document.getElementById(tab === 'text' ? 'textInput' : 'fileInput').classList.add('active');
    
    currentTab = tab;
}

function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.txt') && !file.name.toLowerCase().endsWith('.log')) {
        showMessage('Please select a .txt or .log file.', 'error');
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        document.getElementById('logInput').value = e.target.result;
        showMessage(`File "${file.name}" loaded successfully!`, 'success');
        // Auto-convert after file load
        setTimeout(convertLog, 500);
    };
    reader.readAsText(file);
}

// Drag and drop functionality
function initializeDragDrop() {
    const fileUpload = document.getElementById('fileUpload');
    
    fileUpload.addEventListener('dragover', (e) => {
        e.preventDefault();
        fileUpload.classList.add('dragover');
    });
    
    fileUpload.addEventListener('dragleave', (e) => {
        e.preventDefault();
        fileUpload.classList.remove('dragover');
    });
    
    fileUpload.addEventListener('drop', (e) => {
        e.preventDefault();
        fileUpload.classList.remove('dragover');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            document.getElementById('fileInputElement').files = files;
            handleFileUpload({ target: { files: files } });
        }
    });
}

function showMessage(message, type = 'info') {
    const messagesDiv = document.getElementById('messages');
    const messageElement = document.createElement('div');
    messageElement.className = `${type}-message`;
    messageElement.textContent = message;
    
    messagesDiv.innerHTML = '';
    messagesDiv.appendChild(messageElement);
    
    setTimeout(() => {
        messageElement.remove();
    }, 4000);
}

function showLoading(show = true) {
    const loading = document.getElementById('loading');
    const output = document.getElementById('output');
    
    if (show) {
        loading.classList.add('show');
        output.style.display = 'none';
    } else {
        loading.classList.remove('show');
        output.style.display = 'block';
    }
}

function convertLog() {
    const input = document.getElementById('logInput').value.trim();
    if (!input) {
        showMessage('Please paste a log or upload a file first!', 'error');
        return;
    }

    showLoading(true);
    
    // Add slight delay for better UX
    setTimeout(() => {
        try {
            logEntries = parseLog(input);
            if (logEntries.length === 0) {
                showMessage('No valid log entries found. Please check your log format.', 'error');
                showLoading(false);
                return;
            }
            
            displayLog();
            showStats();
            showMessage(`Successfully converted ${logEntries.length} log entries!`, 'success');
            showLoading(false);
        } catch (error) {
            showMessage('Error parsing log: ' + error.message, 'error');
            showLoading(false);
        }
    }, 500);
}

function parseLog(logText) {
    const lines = logText.split('\n');
    const entries = [];
    let currentEntry = null;
    
    for (let line of lines) {
        line = line.trim();
        if (!line) continue;

        // Check if this line starts a new log entry (has timestamp)
        const timeMatch = line.match(/^(\d{2}:\d{2})\s*-\s*(.+)/);
        
        if (timeMatch) {
            // Save previous entry if it exists and doesn't contain preview text
            if (currentEntry && !currentEntry.fullContent.includes('(This is a preview message. Only you can see this.)')) {
                const message = cleanMessage(currentEntry.message, currentEntry.isNarrate);
                if (message) {
                    entries.push({
                        timestamp: currentEntry.timestamp,
                        characterName: currentEntry.characterName,
                        originalCharacter: currentEntry.originalCharacter,
                        communicationType: currentEntry.communicationType,
                        message: message,
                        isNarrate: currentEntry.isNarrate || false,
                        id: entries.length
                    });
                }
            }
            
            // Start new entry
            const timestamp = timeMatch[1];
            const content = timeMatch[2];
            
            // Parse character name and communication type
            const contentMatch = content.match(/^(.+?)\s+said in\s+(\w+):\s*(.*)$/);
            if (contentMatch) {
                const characterName = contentMatch[1];
                const communicationType = contentMatch[2].toLowerCase();
                const message = contentMatch[3];
                
                // Special handling for Narrate messages - they don't display the speaker
                const isNarrate = communicationType === 'narrate';
                
                currentEntry = {
                    timestamp,
                    characterName: isNarrate ? 'Narrator' : characterName, // Use generic "Narrator" for narrate messages
                    originalCharacter: characterName, // Keep track of original speaker for debug purposes
                    communicationType,
                    message: message,
                    fullContent: content, // Keep track of full content for preview detection
                    isNarrate: isNarrate
                };
            } else {
                currentEntry = null; // Invalid format, skip
            }
        } else if (currentEntry) {
            // This is a continuation line of the current message
            currentEntry.message += '\n' + line;
            currentEntry.fullContent += '\n' + line;
        }
    }
    
    // Don't forget the last entry
    if (currentEntry && !currentEntry.fullContent.includes('(This is a preview message. Only you can see this.)')) {
        const message = cleanMessage(currentEntry.message, currentEntry.isNarrate);
        if (message) {
            entries.push({
                timestamp: currentEntry.timestamp,
                characterName: currentEntry.characterName,
                originalCharacter: currentEntry.originalCharacter,
                communicationType: currentEntry.communicationType,
                message: message,
                isNarrate: currentEntry.isNarrate || false,
                id: entries.length
            });
        }
    }

    return entries;
}

function cleanMessage(message, isNarrate = false) {
    // For narrate messages, preserve all HTML formatting to maintain visual appearance
    if (isNarrate) {
        // Convert SigroganaLegends font tags to standard HTML
        message = message.replace(/<font size=([^>]*)>/g, '<span style="font-size: $1em;">');
        message = message.replace(/<font color=([^>]*)>/g, '<span style="color: $1;">');
        message = message.replace(/<\/font>/g, '</span>');
        
        // Preserve audio tags with proper attributes (important for functionality)
        message = message.replace(/<audio([^>]*?)control>/g, '<audio$1 controls>');
        message = message.replace(/<audio([^>]*?)controls>/g, '<audio$1 controls>');
        
        // Preserve line breaks and formatting
        message = message.replace(/\n/g, '<br>');
        
        // Clean up only minimal whitespace but preserve formatting
        message = message.trim();
        
        return message;
    }
    
    // For non-narrate messages, use original cleaning logic
    // Preserve color span tags while removing other HTML
    message = message.replace(/<span class="clr_([^"]+)"[^>]*>/g, '<span class="clr_$1">');
    message = message.replace(/<\/span>/g, '</span>');
    
    // Remove other HTML tags but preserve bold and italic
    message = message.replace(/<b>/g, '<strong>');
    message = message.replace(/<\/b>/g, '</strong>');
    message = message.replace(/<i>/g, '<em>');
    message = message.replace(/<\/i>/g, '</em>');
    
    // Remove all other HTML tags except preserved ones
    message = message.replace(/<(?!\/?(?:span|strong|em)\b)[^>]*>/g, '');
    
    // Clean up excessive whitespace but preserve intentional formatting
    message = message.replace(/\s+/g, ' ').trim();
    
    // Remove empty messages
    if (!message || message === '...' || message === '.') return '';
    
    return message;
}

function displayLog() {
    const output = document.getElementById('output');
    output.innerHTML = '';

    const filteredEntries = filterEntries();
    const trimmedEntries = applyTrimming(filteredEntries); // Apply trimming

    if (trimmedEntries.length === 0) {
        output.innerHTML = '<p style="text-align: center; color: var(--text-muted); font-style: italic;">No entries match current filters.</p>';
        updateTrimStats(0, 0, 0); // Update stats for empty result
        return;
    }

    const fragment = document.createDocumentFragment();

    for (let entry of trimmedEntries) {
        const entryDiv = document.createElement('div');
        entryDiv.className = `log-entry ${entry.communicationType}`;
        
        // Check if character has a photo (only for non-narrate messages)
        const avatarHtml = (!entry.isNarrate && characterPhotos[entry.originalCharacter || entry.characterName]) 
            ? `<img src="${characterPhotos[entry.originalCharacter || entry.characterName]}" alt="${entry.originalCharacter || entry.characterName}" class="character-avatar">` 
            : '';
        
        // For narrate messages, don't show character name
        const characterDisplay = entry.isNarrate ? '' : `<span class="character-name">${entry.characterName}</span>`;
        
        entryDiv.innerHTML = `
            <div class="log-header">
                ${avatarHtml}
                <span class="timestamp">${entry.timestamp}</span>
                ${characterDisplay}
                <span class="communication-type">${entry.communicationType}</span>
            </div>
            <div class="log-content">${entry.message}</div>
        `;
        
        fragment.appendChild(entryDiv);
    }

    output.appendChild(fragment);
    
    // Update trim stats
    const originalCount = filteredEntries.length;
    const displayedCount = trimmedEntries.length;
    const trimmedCount = originalCount - displayedCount;
    updateTrimStats(originalCount, displayedCount, trimmedCount);
}

function applyTrimming(entries) {
    if (entries.length === 0) return entries;
    
    const startIndex = Math.min(trimSettings.start, entries.length);
    const endIndex = Math.max(0, entries.length - trimSettings.end);
    
    if (startIndex >= endIndex) return []; // All entries trimmed
    
    return entries.slice(startIndex, endIndex);
}

function updateTrimSettings() {
    const startSlider = document.getElementById('trimStart');
    const endSlider = document.getElementById('trimEnd');
    
    trimSettings.start = parseInt(startSlider.value);
    trimSettings.end = parseInt(endSlider.value);
    
    // Update the display values
    document.getElementById('trimStartValue').textContent = trimSettings.start;
    document.getElementById('trimEndValue').textContent = trimSettings.end;
    
    // Refresh the display
    displayLog();
}

function resetTrimming() {
    document.getElementById('trimStart').value = 0;
    document.getElementById('trimEnd').value = 0;
    trimSettings.start = 0;
    trimSettings.end = 0;
    
    document.getElementById('trimStartValue').textContent = '0';
    document.getElementById('trimEndValue').textContent = '0';
    
    displayLog();
}

function updateTrimSliderLimits() {
    const filteredEntries = filterEntries();
    const maxEntries = filteredEntries.length;
    
    const startSlider = document.getElementById('trimStart');
    const endSlider = document.getElementById('trimEnd');
    
    startSlider.max = Math.max(0, maxEntries - 1);
    endSlider.max = Math.max(0, maxEntries - 1);
    
    // Reset values if they exceed the new limits
    if (trimSettings.start >= maxEntries) {
        trimSettings.start = 0;
        startSlider.value = 0;
        document.getElementById('trimStartValue').textContent = '0';
    }
    
    if (trimSettings.end >= maxEntries) {
        trimSettings.end = 0;
        endSlider.value = 0;
        document.getElementById('trimEndValue').textContent = '0';
    }
}

function updateTrimStats(original, displayed, trimmed) {
    const trimStats = document.getElementById('trimStats');
    if (trimmed > 0) {
        trimStats.innerHTML = `<div class="stat-item">Showing: <span class="stat-value">${displayed}</span> of <span class="stat-value">${original}</span> entries (${trimmed} trimmed)</div>`;
        trimStats.style.display = 'block';
    } else {
        trimStats.style.display = 'none';
    }
}

function showStats() {
    const stats = document.getElementById('stats');
    const trimControls = document.getElementById('trimControls');
    const total = logEntries.length;
    const byType = {};
    const uniqueCharacters = new Set();

    for (let entry of logEntries) {
        byType[entry.communicationType] = (byType[entry.communicationType] || 0) + 1;
        uniqueCharacters.add(entry.characterName);
    }

    stats.innerHTML = `
        <div class="stat-item">Total Entries: <span class="stat-value">${total}</span></div>
        <div class="stat-item">Say: <span class="stat-value">${byType.say || 0}</span></div>
        <div class="stat-item">Emote: <span class="stat-value">${byType.emote || 0}</span></div>
        <div class="stat-item">LOOC: <span class="stat-value">${byType.looc || 0}</span></div>
        <div class="stat-item">OOC: <span class="stat-value">${byType.ooc || 0}</span></div>
        <div class="stat-item">Narrate: <span class="stat-value">${byType.narrate || 0}</span></div>
        <div class="stat-item">Unique Characters: <span class="stat-value">${uniqueCharacters.size}</span></div>
    `;
    stats.style.display = 'flex';
    trimControls.style.display = 'block'; // Show trim controls
    
    // Update trim slider limits when stats are shown
    updateTrimSliderLimits();
}

function clearAll() {
    document.getElementById('logInput').value = '';
    document.getElementById('fileInputElement').value = '';
    document.getElementById('characterSearch').value = '';
    document.getElementById('output').innerHTML = '<p style="text-align: center; color: var(--text-muted); font-style: italic;">Converted log will appear here...</p>';
    document.getElementById('stats').style.display = 'none';
    document.getElementById('trimControls').style.display = 'none'; // Hide trim controls
    document.getElementById('trimStats').style.display = 'none'; // Hide trim stats
    document.getElementById('messages').innerHTML = '';
    logEntries = [];
    characterPhotos = {}; // Clear character photos
    resetTrimming(); // Reset trim settings
    showMessage('All data cleared.', 'success');
}

function exportLog() {
    if (logEntries.length === 0) {
        showMessage('No log to export! Please convert a log first.', 'error');
        return;
    }

    const filteredEntries = filterEntries();
    const trimmedEntries = applyTrimming(filteredEntries); // Apply trimming to get final entries
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, '-');
    
    // Note: HTML export preserves interactive elements like audio players in narrate messages
    // PDF export would break audio functionality - HTML is recommended for full feature support
    let html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Nyx's Log Export - ${timestamp}</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
        
        body { 
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; 
            background: linear-gradient(135deg, #0a0a0f 0%, #1a1a2e 50%, #16213e 100%); 
            color: #ffffff; 
            padding: 20px; 
            line-height: 1.6;
            min-height: 100vh;
        }
        
        .container {
            max-width: 900px;
            margin: 0 auto;
            background: rgba(26, 26, 46, 0.95);
            border: 1px solid #2d3748;
            border-radius: 16px;
            padding: 30px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.4);
        }
        
        h1 {
            text-align: center;
            margin-bottom: 30px;
            background: linear-gradient(135deg, #ffffff 0%, #e94560 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
            font-size: 2rem;
            font-weight: 700;
        }
        
        .export-info {
            text-align: center;
            color: #b0b3b8;
            margin-bottom: 30px;
            font-size: 14px;
        }
        
        .log-entry { 
            margin: 16px 0; 
            padding: 16px; 
            border-left: 3px solid #0f3460; 
            background: rgba(30,30,45,0.8); 
            border-radius: 8px;
            transition: all 0.3s ease;
        }
        
        .log-entry:hover {
            background: rgba(30, 41, 62, 0.9);
            transform: translateX(4px);
        }
        
        .log-header { 
            font-size: 13px; 
            opacity: 0.9; 
            margin-bottom: 10px; 
            display: flex;
            gap: 16px;
            flex-wrap: wrap;
            align-items: center;
        }
        
        .character-avatar {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: 2px solid #0f3460;
            object-fit: cover;
            flex-shrink: 0;
        }
        
        .timestamp { 
            color: #e94560; 
            font-weight: 600; 
            font-family: 'JetBrains Mono', monospace;
        }
        
        .character-name { 
            color: #ffffff; 
            font-weight: 600; 
        }
        
        .communication-type { 
            background: rgba(15, 52, 96, 0.3); 
            padding: 4px 10px; 
            border-radius: 6px; 
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        
        .log-content {
            color: #ffffff;
            font-size: 14px;
            line-height: 1.7;
        }
        
        /* Communication type specific styling */
        .say { border-left-color: #10b981; }
        .emote { border-left-color: #f59e0b; }
        .looc { border-left-color: #ef4444; }
        .ooc { border-left-color: #3b82f6; }
        .narrate { 
            border-left-color: #8b5cf6;
            background: rgba(139, 92, 246, 0.03);
            position: relative;
        }

        .narrate::before {
            content: '';
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 4px;
            background: linear-gradient(180deg, #8b5cf6, #a855f7, #8b5cf6);
            border-radius: 0 2px 2px 0;
        }

        .say .communication-type { background: rgba(16, 185, 129, 0.2); }
        .emote .communication-type { background: rgba(245, 158, 11, 0.2); }
        .looc .communication-type { background: rgba(239, 68, 68, 0.2); }
        .ooc .communication-type { background: rgba(59, 130, 246, 0.2); }
        .narrate .communication-type { background: rgba(139, 92, 246, 0.2); }
        
        /* Special styling for narrate messages to handle HTML content */
        .narrate .log-content {
            line-height: 1.6;
        }

        .narrate .log-content span[style*="color"] {
            font-weight: 500;
        }

        .narrate .log-content span[style*="font-size"] {
            display: inline-block;
        }

        .narrate .log-content audio {
            width: 100%;
            max-width: 400px;
            margin: 8px 0;
            border-radius: 8px;
            background: rgba(0, 0, 0, 0.3);
        }
        
        /*  Color span classes with readable contrast */
        .clr_red { color: #ff6b6b; font-weight: 500; }
        .clr_lred { color: #ff8e8e; font-weight: 500; }
        .clr_dred { color: #e55555; font-weight: 500; }
        .clr_ora { color: #ff922b; font-weight: 500; }
        .clr_lora { color: #ffc078; font-weight: 500; }
        .clr_dora { color: #fd7e14; font-weight: 500; }
        .clr_yel { color: #ffd43b; font-weight: 500; }
        .clr_lyel { color: #fff3bf; font-weight: 500; }
        .clr_dyel { color: #fab005; font-weight: 500; }
        .clr_gre { color: #51cf66; font-weight: 500; }
        .clr_lgre { color: #8ce99a; font-weight: 500; }
        .clr_dgre { color: #40c057; font-weight: 500; }
        .clr_blu { color: #4dabf7; font-weight: 500; }
        .clr_lblu { color: #74c0fc; font-weight: 500; }
        .clr_dblu { color: #339af0; font-weight: 500; }
        .clr_ind { color: #845ef7; font-weight: 500; }
        .clr_vio { color: #cc5de8; font-weight: 500; }
        .clr_dind { color: #7048e8; font-weight: 500; }
        .clr_pur { color: #d0bfff; font-weight: 500; }
        .clr_pin { color: #f783ac; font-weight: 500; }
        .clr_dpin { color: #e64980; font-weight: 500; }
        .clr_cya { color: #22d3ee; font-weight: 500; }
        .clr_turq { color: #15aabf; font-weight: 500; }
        .clr_teal { color: #12b886; font-weight: 500; }

        @media (max-width: 768px) {
            .container { margin: 10px; padding: 20px; }
            .log-header { flex-direction: column; gap: 8px; align-items: flex-start; }
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>Nyx's Log Export</h1>
        <div class="export-info">
            Exported on ${new Date().toLocaleString()} • ${trimmedEntries.length} entries
        </div>
`;

    for (let entry of trimmedEntries) {
        // Check if character has a photo
        const avatarHtml = characterPhotos[entry.characterName] 
            ? `<img src="${characterPhotos[entry.characterName]}" alt="${entry.characterName}" class="character-avatar" style="width: 32px; height: 32px; border-radius: 50%; border: 2px solid #0f3460; object-fit: cover; margin-right: 8px;">` 
            : '';

        html += `
        <div class="log-entry ${entry.communicationType}">
            <div class="log-header">
                ${avatarHtml}
                <span class="timestamp">${entry.timestamp}</span>
                <span class="character-name">${entry.characterName}</span>
                <span class="communication-type">${entry.communicationType}</span>
            </div>
            <div class="log-content">${entry.message}</div>
        </div>`;
    }

    html += `
    </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nyx-log-export-${timestamp}.html`;
    a.click();
    URL.revokeObjectURL(url);
    
    showMessage(`Successfully exported ${trimmedEntries.length} entries to HTML!`, 'success');
}

// Character Photo Management Functions
function showCharacterPhotos() {
    if (logEntries.length === 0) {
        showMessage('Please convert a log first to manage character photos.', 'error');
        return;
    }

    const modal = document.getElementById('characterPhotosModal');
    const photoList = document.getElementById('characterPhotoList');
    
    // Get unique characters
    const uniqueCharacters = [...new Set(logEntries.map(entry => entry.characterName))];
    
    if (uniqueCharacters.length === 0) {
        photoList.innerHTML = '<p style="text-align: center; color: var(--text-muted); font-style: italic;">No characters found in the log.</p>';
        modal.classList.add('show');
        return;
    }

    let html = '';
    for (let characterName of uniqueCharacters.sort()) {
        const hasPhoto = characterPhotos[characterName];
        
        html += `
            <div class="character-photo-item">
                <div class="character-photo-preview ${hasPhoto ? '' : 'no-image'}">
                    ${hasPhoto 
                        ? `<img src="${characterPhotos[characterName]}" alt="${characterName}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">` 
                        : 'No Image'
                    }
                </div>
                <div class="character-photo-info">
                    <div class="character-photo-name">${characterName}</div>
                    <div class="character-photo-actions">
                        <label class="photo-upload btn-small">
                            <input type="file" accept="image/*" onchange="handlePhotoUpload(event, '${characterName.replace(/'/g, "\\'")}')">
                            ${hasPhoto ? 'Change Photo' : 'Add Photo'}
                        </label>
                        ${hasPhoto ? `<button class="btn-small btn-secondary" onclick="removePhoto('${characterName.replace(/'/g, "\\'")}')">Remove</button>` : ''}
                    </div>
                </div>
            </div>
        `;
    }
    
    photoList.innerHTML = html;
    modal.classList.add('show');
}

function hideCharacterPhotos() {
    const modal = document.getElementById('characterPhotosModal');
    modal.classList.remove('show');
}

function handlePhotoUpload(event, characterName) {
    const file = event.target.files[0];
    if (!file) return;

    // Check if it's an image
    if (!file.type.startsWith('image/')) {
        showMessage('Please select a valid image file.', 'error');
        return;
    }

    // Check file size (limit to 5MB)
    if (file.size > 5 * 1024 * 1024) {
        showMessage('Image file size must be less than 5MB.', 'error');
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        // Resize the image before storing
        resizeImage(e.target.result, 200, 200, (resizedDataUrl) => {
            characterPhotos[characterName] = resizedDataUrl;
            saveCharacterPhotos(); // Save to localStorage
            showMessage(`Photo updated for ${characterName}!`, 'success');
            
            // Refresh the modal
            showCharacterPhotos();
            
            // Refresh the log display to show new avatars
            displayLog();
        });
    };
    reader.readAsDataURL(file);
}

function resizeImage(dataUrl, maxWidth, maxHeight, callback) {
    const img = new Image();
    img.onload = function() {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Calculate new dimensions
        let { width, height } = img;
        
        if (width > height) {
            if (width > maxWidth) {
                height = (height * maxWidth) / width;
                width = maxWidth;
            }
        } else {
            if (height > maxHeight) {
                width = (width * maxHeight) / height;
                height = maxHeight;
            }
        }
        
        canvas.width = width;
        canvas.height = height;
        
        // Draw and get resized image
        ctx.drawImage(img, 0, 0, width, height);
        callback(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.src = dataUrl;
}

function removePhoto(characterName) {
    if (confirm(`Remove photo for ${characterName}?`)) {
        delete characterPhotos[characterName];
        saveCharacterPhotos(); // Save to localStorage
        showMessage(`Photo removed for ${characterName}.`, 'success');
        
        // Refresh the modal
        showCharacterPhotos();
        
        // Refresh the log display
        displayLog();
    }
}

// Close modal when clicking outside
document.addEventListener('click', function(event) {
    const modal = document.getElementById('characterPhotosModal');
    if (event.target === modal) {
        hideCharacterPhotos();
    }
});

// Close modal with Escape key
document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
        hideCharacterPhotos();
    }
});

// Add event listeners for filters
document.addEventListener('DOMContentLoaded', function() {
    const checkboxes = ['showSay', 'showEmote', 'showLOOC', 'showOOC'];
    checkboxes.forEach(id => {
        document.getElementById(id).addEventListener('change', () => {
            updateTrimSliderLimits();
            displayLog();
        });
    });
    
    // Add event listener for character search
    document.getElementById('characterSearch').addEventListener('input', () => {
        updateTrimSliderLimits();
        displayLog();
    });
    
    // Add event listeners for trim sliders
    document.getElementById('trimStart').addEventListener('input', updateTrimSettings);
    document.getElementById('trimEnd').addEventListener('input', updateTrimSettings);
    
    // Initialize drag and drop
    initializeDragDrop();
    
    // Initialize tab switching
    document.querySelectorAll('.input-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            switchTab(e.target.textContent.toLowerCase().includes('text') ? 'text' : 'file');
        });
    });
    
    // Load saved character photos
    loadCharacterPhotos();
});

// LocalStorage functions for character photos
function saveCharacterPhotos() {
    try {
        localStorage.setItem('nyxLogConverter_characterPhotos', JSON.stringify(characterPhotos));
    } catch (e) {
        console.warn('Could not save character photos to localStorage:', e);
    }
}

function loadCharacterPhotos() {
    try {
        const saved = localStorage.getItem('nyxLogConverter_characterPhotos');
        if (saved) {
            characterPhotos = JSON.parse(saved);
        }
    } catch (e) {
        console.warn('Could not load character photos from localStorage:', e);
        characterPhotos = {};
    }
}

// Add this function that's referenced but missing
function filterEntries() {
    const showSay = document.getElementById('showSay').checked;
    const showEmote = document.getElementById('showEmote').checked;
    const showLOOC = document.getElementById('showLOOC').checked;
    const showOOC = document.getElementById('showOOC').checked;
    const characterSearch = document.getElementById('characterSearch').value.toLowerCase();

    return logEntries.filter(entry => {
        // Filter by communication type
        if (entry.communicationType === 'say' && !showSay) return false;
        if (entry.communicationType === 'emote' && !showEmote) return false;
        if (entry.communicationType === 'looc' && !showLOOC) return false;
        if (entry.communicationType === 'ooc' && !showOOC) return false;

        // Filter by character name
        if (characterSearch && !entry.characterName.toLowerCase().includes(characterSearch)) {
            return false;
        }

        return true;
    });
}