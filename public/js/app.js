const REFRESH_INTERVAL = 30000;

function formatBytes(bytes, decimals = 1) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

async function fetchMetrics() {
    try {
        const response = await fetch('/api/memory');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        renderDashboard(data);
    } catch (error) {
        console.error('Fetch error:', error);
    }
}

function renderDashboard(data) {
    const grid = document.getElementById('dashboard-grid');
    const template = document.getElementById('card-template');

    grid.innerHTML = '';

    data.forEach(host => {
        const clone = template.content.cloneNode(true);
        const card = clone.querySelector('.memory-card');

        card.setAttribute('data-type', host.type);

        if (host.metrics.usePercent > 90) {
            card.classList.add('critical');
        } else if (host.metrics.usePercent > 75) {
            card.classList.add('warning');
        }

        clone.querySelector('.host-label').textContent = host.label;
        clone.querySelector('.host-type').textContent = host.type;
        clone.querySelector('.percent-value').textContent = host.metrics.usePercent;

        const fill = clone.querySelector('.progress-fill');
        fill.style.width = '0%';
        requestAnimationFrame(() => {
            fill.style.width = `${host.metrics.usePercent}%`;
        });

        clone.querySelector('.detail-used').textContent = formatBytes(host.metrics.used);
        clone.querySelector('.detail-free').textContent = formatBytes(host.metrics.available);
        clone.querySelector('.detail-total').textContent = formatBytes(host.metrics.total);

        grid.appendChild(clone);
    });

    if (data.length === 0) {
        grid.innerHTML = '<div class="loading">No hosts responding</div>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    fetchMetrics();
    setInterval(fetchMetrics, REFRESH_INTERVAL);
});
