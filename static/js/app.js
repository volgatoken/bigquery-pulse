// Application State
let appState = {
    releases: [],
    filteredReleases: [],
    currentFilter: 'all',
    searchQuery: '',
    selectedRelease: null
};

// SVG Progress Ring Configuration
const CIRCLE_RADIUS = 14;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS; // ~87.96

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    refreshIcon: document.getElementById('refresh-icon'),
    lastUpdatedText: document.getElementById('last-updated'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    filterPills: document.getElementById('filter-pills'),
    releasesList: document.getElementById('releases-list'),
    loadingState: document.getElementById('loading-state'),
    errorState: document.getElementById('error-state'),
    errorMessage: document.getElementById('error-message'),
    emptyState: document.getElementById('empty-state'),
    retryBtn: document.getElementById('error-retry-btn'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    
    // Stats Count
    statAllCount: document.getElementById('stat-all-count'),
    statFeatureCount: document.getElementById('stat-feature-count'),
    statIssueCount: document.getElementById('stat-issue-count'),
    statDeprecatedCount: document.getElementById('stat-deprecated-count'),
    statCards: document.querySelectorAll('.stat-card'),

    // Modal
    tweetModal: document.getElementById('tweet-modal'),
    tweetClose: document.getElementById('tweet-close'),
    tweetText: document.getElementById('tweet-text'),
    charCounter: document.getElementById('char-counter'),
    charProgressCircle: document.getElementById('char-progress-circle'),
    tweetSubmit: document.getElementById('tweet-submit'),
    linkPreviewDesc: document.getElementById('link-preview-desc'),
    linkPreviewUrl: document.getElementById('link-preview-url'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastIcon: document.getElementById('toast-icon'),
    toastMessage: document.getElementById('toast-message')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchReleases();
    setupProgressRing();
});

// Setup Progress Ring SVG
function setupProgressRing() {
    elements.charProgressCircle.style.strokeDasharray = `${CIRCLE_CIRCUMFERENCE} ${CIRCLE_CIRCUMFERENCE}`;
    elements.charProgressCircle.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE;
}

// Event Listeners
function setupEventListeners() {
    // Refresh button click
    elements.refreshBtn.addEventListener('click', () => fetchReleases(true));
    
    // Retry button click
    elements.retryBtn.addEventListener('click', () => fetchReleases(true));
    
    // Reset filters button click
    elements.resetFiltersBtn.addEventListener('click', resetSearchAndFilters);
    
    // Search input change
    elements.searchInput.addEventListener('input', (e) => {
        appState.searchQuery = e.target.value.trim();
        elements.clearSearchBtn.style.display = appState.searchQuery ? 'block' : 'none';
        filterAndRender();
    });
    
    // Clear search button
    elements.clearSearchBtn.addEventListener('click', () => {
        elements.searchInput.value = '';
        appState.searchQuery = '';
        elements.clearSearchBtn.style.display = 'none';
        filterAndRender();
        elements.searchInput.focus();
    });
    
    // Filter pills click
    elements.filterPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;
        
        // Remove active class from all pills
        elements.filterPills.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        
        appState.currentFilter = pill.dataset.filter;
        filterAndRender();
    });

    // Stat cards click (filter by category quickly)
    elements.statCards.forEach(card => {
        card.addEventListener('click', () => {
            const category = card.dataset.category;
            let targetFilter = 'all';
            
            if (category === 'feature') targetFilter = 'Feature';
            else if (category === 'issue') targetFilter = 'Issue';
            else if (category === 'deprecated') targetFilter = 'Deprecated';
            
            // Find the matching filter pill and trigger click
            const targetPill = elements.filterPills.querySelector(`[data-filter="${targetFilter}"]`);
            if (targetPill) targetPill.click();
        });
    });

    // Modal Close
    elements.tweetClose.addEventListener('click', closeTweetModal);
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) closeTweetModal();
    });

    // Modal Tweet Textarea Input
    elements.tweetText.addEventListener('input', updateCharCount);

    // Modal Tweet Submit
    elements.tweetSubmit.addEventListener('click', postToTwitter);
}

// Fetch Release Notes from API
async function fetchReleases(forceRefresh = false) {
    showLoading(true);
    elements.refreshBtn.classList.add('spinning');
    elements.refreshBtn.disabled = true;

    try {
        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            appState.releases = data.releases;
            updateStats();
            filterAndRender();
            
            // Update timestamp
            const now = new Date();
            elements.lastUpdatedText.textContent = `Last updated: ${now.toLocaleTimeString()}`;
            
            if (forceRefresh) {
                showToast("Release notes refreshed!", "success");
            }
        } else {
            throw new Error(data.details || "Unknown API error");
        }
    } catch (error) {
        console.error("Failed to fetch release notes:", error);
        elements.errorMessage.textContent = `Could not fetch feed. Details: ${error.message}`;
        showError(true);
    } finally {
        showLoading(false);
        elements.refreshBtn.classList.remove('spinning');
        elements.refreshBtn.disabled = false;
    }
}

// Update Stats Board
function updateStats() {
    const stats = {
        all: appState.releases.length,
        feature: 0,
        issue: 0,
        deprecated: 0
    };

    appState.releases.forEach(item => {
        const cat = item.category.toLowerCase();
        if (cat === 'feature') stats.feature++;
        else if (cat === 'issue') stats.issue++;
        else if (cat === 'deprecated') stats.deprecated++;
    });

    // Animate numbers
    animateNumber(elements.statAllCount, stats.all);
    animateNumber(elements.statFeatureCount, stats.feature);
    animateNumber(elements.statIssueCount, stats.issue);
    animateNumber(elements.statDeprecatedCount, stats.deprecated);
}

// Counter animation
function animateNumber(element, targetVal) {
    let currentVal = parseInt(element.textContent) || 0;
    if (currentVal === targetVal) return;
    
    const duration = 800; // ms
    const startTime = performance.now();

    function update(timestamp) {
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Ease out quad
        const easeProgress = progress * (2 - progress);
        const nextVal = Math.floor(currentVal + (targetVal - currentVal) * easeProgress);
        
        element.textContent = nextVal;

        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            element.textContent = targetVal;
        }
    }
    requestAnimationFrame(update);
}

// Filter and Render Feed list
function filterAndRender() {
    const filter = appState.currentFilter;
    const query = appState.searchQuery.toLowerCase();

    appState.filteredReleases = appState.releases.filter(item => {
        // Category check
        const matchCategory = filter === 'all' || item.category === filter;
        
        // Search query check
        const matchQuery = !query || 
            item.date.toLowerCase().includes(query) ||
            item.category.toLowerCase().includes(query) ||
            item.plain_text.toLowerCase().includes(query);
            
        return matchCategory && matchQuery;
    });

    renderFeed();
}

// Render release items to list
function renderFeed() {
    elements.releasesList.innerHTML = '';
    
    if (appState.filteredReleases.length === 0) {
        showEmpty(true);
        return;
    }
    
    showEmpty(false);
    showError(false);

    appState.filteredReleases.forEach((item, index) => {
        const card = document.createElement('article');
        
        // Determine category modifier
        let catClass = 'category-other';
        const cat = item.category.toLowerCase();
        if (cat === 'feature') catClass = 'category-feature';
        else if (cat === 'issue') catClass = 'category-issue';
        else if (cat === 'change') catClass = 'category-change';
        else if (cat === 'deprecated') catClass = 'category-deprecated';
        else if (cat === 'announcement') catClass = 'category-announcement';

        card.className = `release-card ${catClass}`;
        card.setAttribute('data-id', item.id);
        // Fade in animation offset
        card.style.animation = `fadeInUp 0.4s ease forwards ${index * 0.05}s`;
        card.style.opacity = '0';
        card.style.transform = 'translateY(15px)';

        // Format dates
        const dateHtml = `<span class="release-date"><i class="fa-regular fa-calendar"></i> ${item.date}</span>`;

        card.innerHTML = `
            <div class="card-header">
                <div class="badge-wrapper">
                    <span class="category-badge">${item.category}</span>
                    ${dateHtml}
                </div>
                <div class="card-actions">
                    <button class="btn-card btn-tweet" title="Share this update on X / Twitter" aria-label="Tweet this release note">
                        <i class="fa-brands fa-x-twitter"></i>
                    </button>
                    <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="btn-card" title="Open official documentation page" aria-label="Open documentation link">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                </div>
            </div>
            <div class="card-content">
                ${item.description}
            </div>
        `;

        // Event listener for the share button
        const tweetBtn = card.querySelector('.btn-tweet');
        tweetBtn.addEventListener('click', () => openTweetModal(item));

        elements.releasesList.appendChild(card);
    });
}

// Reset Search & Filters
function resetSearchAndFilters() {
    elements.searchInput.value = '';
    appState.searchQuery = '';
    elements.clearSearchBtn.style.display = 'none';
    
    elements.filterPills.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    elements.filterPills.querySelector('[data-filter="all"]').classList.add('active');
    appState.currentFilter = 'all';
    
    filterAndRender();
}

// Open Tweet Modal
function openTweetModal(release) {
    appState.selectedRelease = release;
    
    // Set link preview metadata
    elements.linkPreviewDesc.textContent = truncateString(release.plain_text, 90);
    // Parse domains to show neatly
    try {
        const urlObj = new URL(release.link);
        elements.linkPreviewUrl.textContent = urlObj.hostname;
    } catch {
        elements.linkPreviewUrl.textContent = "cloud.google.com";
    }

    // Auto-generate starting tweet content
    // We want the total length to be safe. Let's calculate spacing.
    const hashtag = " #BigQuery";
    const header = `BigQuery [${release.category}] (${release.date}):\n\n`;
    const readMore = `\n\nDetails: ${release.link}`;
    
    // Available length for the description body
    const staticLength = header.length + readMore.length + hashtag.length;
    const maxDescLength = 280 - staticLength - 4; // safety offset
    
    let descBody = release.plain_text;
    if (descBody.length > maxDescLength) {
        descBody = descBody.substring(0, maxDescLength - 3) + "...";
    }
    
    const initialText = `${header}${descBody}${readMore}${hashtag}`;
    
    elements.tweetText.value = initialText;
    updateCharCount();
    
    // Show Modal
    elements.tweetModal.classList.remove('hidden');
    elements.tweetModal.setAttribute('aria-hidden', 'false');
    // Delay adding the class to trigger CSS transition
    setTimeout(() => {
        elements.tweetModal.classList.add('show');
    }, 10);
    
    // Focus textarea
    elements.tweetText.focus();
}

// Close Tweet Modal
function closeTweetModal() {
    elements.tweetModal.classList.remove('show');
    elements.tweetModal.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
        elements.tweetModal.classList.add('hidden');
        appState.selectedRelease = null;
    }, 200); // match transition duration
}

// Character counter and ring animation
function updateCharCount() {
    const text = elements.tweetText.value;
    const length = text.length;
    
    elements.charCounter.textContent = `${length} / 280`;
    
    // Update colors
    elements.charCounter.classList.remove('warning', 'error');
    elements.tweetSubmit.disabled = false;
    
    if (length > 280) {
        elements.charCounter.classList.add('error');
        elements.tweetSubmit.disabled = true;
    } else if (length >= 250) {
        elements.charCounter.classList.add('warning');
    }
    
    // Update SVG Circle
    const percentage = Math.min(length / 280, 1);
    const offset = CIRCLE_CIRCUMFERENCE - (percentage * CIRCLE_CIRCUMFERENCE);
    elements.charProgressCircle.style.strokeDashoffset = offset;
    
    // Set circle stroke color based on count
    if (length > 280) {
        elements.charProgressCircle.style.stroke = '#f43f5e'; // red
    } else if (length >= 250) {
        elements.charProgressCircle.style.stroke = '#f59e0b'; // orange
    } else {
        elements.charProgressCircle.style.stroke = '#6366f1'; // indigo
    }
}

// Post intent to X/Twitter
function postToTwitter() {
    const text = elements.tweetText.value;
    if (text.length > 280) {
        showToast("Post is too long!", "info");
        return;
    }
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    
    closeTweetModal();
    showToast("Opening X/Twitter...", "success");
}

// Helper: Show/Hide Loading
function showLoading(show) {
    if (show) {
        elements.loadingState.classList.remove('hidden');
        elements.releasesList.classList.add('hidden');
        elements.emptyState.classList.add('hidden');
        elements.errorState.classList.add('hidden');
    } else {
        elements.loadingState.classList.add('hidden');
        elements.releasesList.classList.remove('hidden');
    }
}

// Helper: Show/Hide Error
function showError(show) {
    if (show) {
        elements.errorState.classList.remove('hidden');
        elements.releasesList.classList.add('hidden');
        elements.loadingState.classList.add('hidden');
        elements.emptyState.classList.add('hidden');
    } else {
        elements.errorState.classList.add('hidden');
    }
}

// Helper: Show/Hide Empty
function showEmpty(show) {
    if (show) {
        elements.emptyState.classList.remove('hidden');
        elements.releasesList.classList.add('hidden');
        elements.loadingState.classList.add('hidden');
        elements.errorState.classList.add('hidden');
    } else {
        elements.emptyState.classList.add('hidden');
        elements.releasesList.classList.remove('hidden');
    }
}

// Helper: Show Toast
let toastTimeout;
function showToast(message, type = "success") {
    clearTimeout(toastTimeout);
    
    elements.toastMessage.textContent = message;
    elements.toast.className = 'toast show';
    
    if (type === 'success') {
        elements.toast.classList.add('toast-success');
        elements.toastIcon.className = 'fa-solid fa-circle-check';
    } else {
        elements.toastIcon.className = 'fa-solid fa-circle-info';
    }
    
    toastTimeout = setTimeout(() => {
        elements.toast.classList.remove('show');
    }, 3000);
}

// Helper: Truncate string
function truncateString(str, num) {
    if (str.length <= num) {
        return str;
    }
    return str.slice(0, num) + '...';
}
