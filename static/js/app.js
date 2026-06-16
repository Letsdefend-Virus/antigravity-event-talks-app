// Application State
let allUpdates = [];
let filteredUpdates = [];
let selectedUpdateId = null;
let currentFilter = 'all';
let searchQuery = '';

// DOM Elements
const releaseFeed = document.getElementById('release-feed');
const feedLoading = document.getElementById('feed-loading');
const feedEmpty = document.getElementById('feed-empty');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const refreshBtnText = document.getElementById('refresh-btn-text');

const statsTotalCount = document.getElementById('stats-total-count');
const statsLastUpdated = document.getElementById('stats-last-updated');
const searchInput = document.getElementById('search-input');

// Filters
const filterBtns = {
    all: document.getElementById('filter-all'),
    feature: document.getElementById('filter-feature'),
    change: document.getElementById('filter-change'),
    deprecation: document.getElementById('filter-deprecation'),
    fix: document.getElementById('filter-fix')
};

// Composer Elements
const composerEmptyState = document.getElementById('composer-empty-state');
const composerContentState = document.getElementById('composer-content-state');
const composerBadge = document.getElementById('composer-badge');
const composerDate = document.getElementById('composer-date');
const tweetTextarea = document.getElementById('tweet-textarea');
const charProgress = document.getElementById('char-progress');
const charCounter = document.getElementById('char-counter');
const liveTweetPreview = document.getElementById('live-tweet-preview');
const previewLink = document.getElementById('preview-link');
const tweetBtn = document.getElementById('tweet-btn');
const toast = document.getElementById('toast');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Event Listeners
function setupEventListeners() {
    // Refresh Button
    refreshBtn.addEventListener('click', fetchReleaseNotes);

    // Search Input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        applyFiltersAndSearch();
    });

    // Filter Buttons
    Object.keys(filterBtns).forEach(filter => {
        filterBtns[filter].addEventListener('click', () => {
            setActiveFilter(filter);
        });
    });

    // Tweet Textarea Typing
    tweetTextarea.addEventListener('input', updateTweetComposerStats);

    // Tweet Send Button
    tweetBtn.addEventListener('click', shareOnTwitter);
}

// Fetch Release Notes from Flask API
async function fetchReleaseNotes() {
    showLoading(true);
    try {
        const response = await fetch('/api/release-notes');
        const data = await response.json();
        
        if (data.success) {
            processRawEntries(data.entries);
            updateStats();
            applyFiltersAndSearch();
            showToast('Feed synced successfully!');
        } else {
            console.error('Failed to sync:', data.error);
            showToast('Error syncing feed. Please try again.', true);
        }
    } catch (error) {
        console.error('Error fetching feed:', error);
        showToast('Network error syncing feed.', true);
    } finally {
        showLoading(false);
    }
}

// Process Raw XML Entries into Individual fine-grained updates
function processRawEntries(entries) {
    allUpdates = [];
    
    entries.forEach((entry, entryIndex) => {
        const parsedUpdates = parseContentHtml(entry.content, entry.title, entry.link);
        parsedUpdates.forEach((update, updateIndex) => {
            // Create a unique identifier for each granular update
            update.id = `up-${entryIndex}-${updateIndex}`;
            allUpdates.push(update);
        });
    });
}

// Parse XML content HTML snippet to split it by H3 tags
function parseContentHtml(contentHtml, dateStr, linkUrl) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(contentHtml, 'text/html');
    const children = Array.from(doc.body.children);
    
    const updates = [];
    let currentUpdate = null;

    // Default update if entry content does not start with an H3 tag
    if (children.length > 0 && children[0].tagName !== 'H3') {
        currentUpdate = {
            date: dateStr,
            link: linkUrl,
            type: 'Update',
            htmlElements: [],
            plainText: ''
        };
    }

    children.forEach(child => {
        if (child.tagName === 'H3') {
            // Push previous update if complete
            if (currentUpdate) {
                updates.push(currentUpdate);
            }
            
            const rawType = child.textContent.trim();
            currentUpdate = {
                date: dateStr,
                link: linkUrl,
                type: normalizeType(rawType),
                htmlElements: [],
                plainText: ''
            };
        } else if (currentUpdate) {
            // Append current HTML element representation
            currentUpdate.htmlElements.push(child.outerHTML);
            
            // Format for tweeting plain text representation
            let text = child.textContent.trim();
            if (child.tagName === 'UL') {
                const listItems = Array.from(child.querySelectorAll('li'))
                    .map(li => `• ${li.textContent.trim()}`)
                    .join('\n');
                currentUpdate.plainText += (currentUpdate.plainText ? '\n' : '') + listItems;
            } else {
                currentUpdate.plainText += (currentUpdate.plainText ? '\n' : '') + text;
            }
        }
    });

    // Add last active update
    if (currentUpdate) {
        updates.push(currentUpdate);
    }

    return updates;
}

// Normalize different header types to Feature, Change, Deprecation, Fix
function normalizeType(type) {
    const lower = type.toLowerCase();
    if (lower.includes('feature')) return 'Feature';
    if (lower.includes('change')) return 'Change';
    if (lower.includes('deprecation') || lower.includes('deprecated')) return 'Deprecation';
    if (lower.includes('fix') || lower.includes('bug')) return 'Fix';
    return type; // return raw text if type doesn't fit standard categories
}

// Set active filter
function setActiveFilter(filter) {
    currentFilter = filter;
    
    // Toggle Active Classes
    Object.keys(filterBtns).forEach(key => {
        if (key === filter) {
            filterBtns[key].classList.add('active');
        } else {
            filterBtns[key].classList.remove('active');
        }
    });

    applyFiltersAndSearch();
}

// Apply current Filters and Search keywords
function applyFiltersAndSearch() {
    filteredUpdates = allUpdates.filter(update => {
        // Filter by Type
        if (currentFilter !== 'all') {
            const updateTypeLower = update.type.toLowerCase();
            if (currentFilter === 'feature' && !updateTypeLower.includes('feature')) return false;
            if (currentFilter === 'change' && !updateTypeLower.includes('change')) return false;
            if (currentFilter === 'deprecation' && !updateTypeLower.includes('deprecation')) return false;
            if (currentFilter === 'fix' && !updateTypeLower.includes('fix')) return false;
        }

        // Search text content
        if (searchQuery !== '') {
            const inType = update.type.toLowerCase().includes(searchQuery);
            const inDate = update.date.toLowerCase().includes(searchQuery);
            const inText = update.plainText.toLowerCase().includes(searchQuery);
            return inType || inDate || inText;
        }

        return true;
    });

    renderTimeline();
}

// Render timeline cards dynamically
function renderTimeline() {
    releaseFeed.innerHTML = '';
    
    if (filteredUpdates.length === 0) {
        feedEmpty.classList.remove('hidden');
        return;
    }
    
    feedEmpty.classList.add('hidden');

    filteredUpdates.forEach(update => {
        const isSelected = update.id === selectedUpdateId;
        
        const card = document.createElement('article');
        card.className = `release-card ${isSelected ? 'selected' : ''}`;
        card.id = update.id;
        
        const typeClass = update.type.toLowerCase();
        
        card.innerHTML = `
            <div class="card-header">
                <div class="card-meta">
                    <span class="badge ${typeClass}">${update.type}</span>
                    <span class="card-date"><i class="fa-regular fa-calendar"></i> ${update.date}</span>
                </div>
                ${update.link ? `<a href="${update.link}" target="_blank" class="original-link" title="Open official release notes" onclick="event.stopPropagation()"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
            </div>
            <div class="card-body">
                ${update.htmlElements.join('')}
            </div>
            <div class="card-actions">
                <button class="select-btn">
                    <i class="fa-solid ${isSelected ? 'fa-square-check' : 'fa-square'}"></i> Select to Tweet
                </button>
            </div>
        `;
        
        // Add click listener
        card.addEventListener('click', () => {
            selectUpdateCard(update);
        });

        releaseFeed.appendChild(card);
    });
}

// Select a release card to compose a tweet
function selectUpdateCard(update) {
    const previousSelectedId = selectedUpdateId;
    selectedUpdateId = update.id;

    // Toggle active state classes in DOM without full re-render for efficiency
    if (previousSelectedId) {
        const prevCard = document.getElementById(previousSelectedId);
        if (prevCard) {
            prevCard.classList.remove('selected');
            const prevIcon = prevCard.querySelector('.select-btn i');
            if (prevIcon) prevIcon.className = 'fa-solid fa-square';
        }
    }

    const currentCard = document.getElementById(selectedUpdateId);
    if (currentCard) {
        currentCard.classList.add('selected');
        const currentIcon = currentCard.querySelector('.select-btn i');
        if (currentIcon) currentIcon.className = 'fa-solid fa-square-check';
    }

    // Show Composer Card
    composerEmptyState.classList.add('hidden');
    composerContentState.classList.remove('hidden');

    // Fill Composer Content
    const typeClass = update.type.toLowerCase();
    composerBadge.className = `summary-badge ${typeClass}`;
    composerBadge.textContent = update.type;
    composerDate.textContent = update.date;

    // Draft a concise initial tweet
    const introText = `🚀 BigQuery ${update.type} (${update.date}):\n`;
    const cleanedText = update.plainText.replace(/\s+/g, ' '); // remove double spacing
    
    // Limit to keep space for intro, spaces, ellipses, and URL
    // Twitter counts URL as 23 characters regardless of length.
    const urlReservation = 23;
    const maxCleanTextLength = 280 - introText.length - urlReservation - 5;
    
    let draftBody = cleanedText;
    if (draftBody.length > maxCleanTextLength) {
        draftBody = draftBody.substring(0, maxCleanTextLength - 3) + '...';
    }

    tweetTextarea.value = `${introText}${draftBody}\n\n${update.link}`;
    
    // Update live link preview text
    try {
        const urlDomain = new URL(update.link).hostname;
        previewLink.textContent = urlDomain;
    } catch {
        previewLink.textContent = 'docs.cloud.google.com';
    }

    updateTweetComposerStats();
}

// Live stats update for Twitter composer
function updateTweetComposerStats() {
    const text = tweetTextarea.value;
    
    // Emulate Twitter character counting logic
    // Replace all URLs with a placeholder of length 23
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parsedText = text.replace(urlRegex, 'A'.repeat(23));
    
    const count = parsedText.length;
    const remaining = 280 - count;
    
    charCounter.textContent = remaining;
    
    // Color code and progress indicators
    const progressPercent = Math.min((count / 280) * 100, 100);
    charProgress.style.width = `${progressPercent}%`;

    if (remaining < 0) {
        charCounter.classList.add('danger');
        charProgress.style.background = 'var(--color-deprecation)';
        tweetBtn.disabled = true;
    } else {
        charCounter.classList.remove('danger');
        charProgress.style.background = 'linear-gradient(to right, var(--accent-blue), var(--accent-purple))';
        tweetBtn.disabled = false;
    }

    // Live preview update
    liveTweetPreview.textContent = text;
}

// Trigger Web intent to publish on Twitter / X
function shareOnTwitter() {
    const text = tweetTextarea.value;
    if (text.length === 0) return;

    const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    showToast('Redirected to Twitter composer!');
}

// Toggle loading states UI
function showLoading(isLoading) {
    if (isLoading) {
        feedLoading.classList.remove('hidden');
        releaseFeed.classList.add('hidden');
        feedEmpty.classList.add('hidden');
        
        refreshIcon.classList.add('spin');
        refreshBtnText.textContent = 'Syncing...';
        refreshBtn.disabled = true;
    } else {
        feedLoading.classList.add('hidden');
        releaseFeed.classList.remove('hidden');
        
        refreshIcon.classList.remove('spin');
        refreshBtnText.textContent = 'Refresh Feed';
        refreshBtn.disabled = false;
    }
}

// Update counts & status check date
function updateStats() {
    statsTotalCount.textContent = allUpdates.length;
    
    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    statsLastUpdated.textContent = timeString;
}

// Show standard premium toast notifications
function showToast(message, isError = false) {
    toast.className = 'toast-notification';
    if (isError) {
        toast.style.borderColor = 'var(--color-deprecation)';
        toast.querySelector('.toast-icon').className = 'fa-solid fa-circle-xmark';
        toast.querySelector('.toast-icon').style.color = 'var(--color-deprecation)';
    } else {
        toast.style.borderColor = 'var(--accent-purple)';
        toast.querySelector('.toast-icon').className = 'fa-solid fa-circle-check';
        toast.querySelector('.toast-icon').style.color = 'var(--color-fix)';
    }
    
    toast.querySelector('.toast-message').textContent = message;
    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}
