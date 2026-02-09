const express = require('express');
const { exec } = require('child_process');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Configuration for monitored hosts
// remote: { host: 'IP', user: 'sellington', keyPath: '/app/keys/id_rsa' }
const MONITORED_HOSTS = [
    { label: 'Ubuntu (Dell)', type: 'linux', mode: 'local' },
    {
        label: 'Cortex (Mac Mini)',
        type: 'macos',
        mode: 'remote',
        remote: { host: '10.1.1.55', user: 'sellington', keyPath: '/root/.ssh/id_rsa' }
    },
    {
        label: 'Sidecar (MacBook)',
        type: 'macos',
        mode: 'remote',
        remote: { host: '10.1.1.180', user: 'sellington', keyPath: '/root/.ssh/id_rsa' }
    }
];

// Helper to run commands (Promise wrapper)
function runCommand(command) {
    return new Promise((resolve, reject) => {
        exec(command, (error, stdout, stderr) => {
            if (error) {
                // If SSH fails, we want to know, but not crash the whole Promise.all
                console.error(`Command error: ${command} -> ${stderr || error.message}`);
                resolve(null);
                return;
            }
            resolve(stdout.trim());
        });
    });
}

async function getLinuxMemory() {
    // Read /proc/meminfo is cleaner, but 'free -b' is standard and easy to parse
    // Output of free -b:
    //               total        used        free      shared  buff/cache   available
    // Mem:    33555230720  3298533376 27856379904    19054592  2400317440 29845766144

    const output = await runCommand('free -b');
    if (!output) return null;

    try {
        const lines = output.split('\n');
        // Find line starting with Mem:
        const memLine = lines.find(l => l.startsWith('Mem:'));
        if (!memLine) return null;

        const parts = memLine.split(/\s+/);
        // parts[0] = Mem:, [1]=Total, [2]=Used, [3]=Free, [4]=Shared, [5]=Buff/Cache, [6]=Available
        // Note: "Used" in free command often includes buffer/cache in older versions, but in modern linux "available" is what we want for "free + reclaimable".
        // Real Used = Total - Available.

        const total = parseInt(parts[1], 10);
        const available = parseInt(parts[6], 10);
        const used = total - available;
        const usePercent = Math.round((used / total) * 100);

        return { total, used, available, usePercent };
    } catch (e) {
        console.error('Error parsing linux memory:', e);
        return null;
    }
}

async function getMacOSMemory(config) {
    const sshOpts = `-i ${config.remote.keyPath} -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ConnectTimeout=5 -o BatchMode=yes`;

    // We need both hw.memsize and vm_stat
    const command = `ssh ${sshOpts} ${config.remote.user}@${config.remote.host} "sysctl -n hw.memsize; vm_stat"`;

    const output = await runCommand(command);
    if (!output) return null;

    try {
        const lines = output.split('\n');

        // First line is hw.memsize
        const total = parseInt(lines[0], 10);

        // Second line usually: "Mach Virtual Memory Statistics: (page size of 16384 bytes)"
        // We need to parse that page size.
        let pageSize = 4096; // Fallback
        const headerLine = lines.find(l => l.includes('page size of'));
        if (headerLine) {
            const match = headerLine.match(/page size of (\d+) bytes/);
            if (match && match[1]) {
                pageSize = parseInt(match[1], 10);
            }
        }

        // Remaining lines are vm_stat
        const getVal = (key) => {
            const line = lines.find(l => l.startsWith(key));
            if (!line) return 0;
            const valStr = line.split(':')[1].replace('.', '').trim();
            return parseInt(valStr, 10);
        };

        const pagesFree = getVal('Pages free');
        const pagesSpeculative = getVal('Pages speculative');
        const pagesInactive = getVal('Pages inactive'); // Inactive is "cache", basically available

        // Calculate available memory
        const availableBytes = (pagesFree + pagesSpeculative + pagesInactive) * pageSize;

        // Ensure we don't return negative or weird numbers if logic is slightly off vs total
        const usedBytes = Math.max(0, total - availableBytes);
        const usePercent = Math.round((usedBytes / total) * 100);

        return { total, used: usedBytes, available: availableBytes, usePercent };

    } catch (e) {
        console.error('Error parsing macos memory:', e);
        return null;
    }
}

async function getMetrics(config) {
    let metrics = null;

    if (config.mode === 'local' && config.type === 'linux') {
        metrics = await getLinuxMemory();
    } else if (config.mode === 'remote' && config.type === 'macos') {
        metrics = await getMacOSMemory(config);
    }

    if (!metrics) return null;

    return {
        label: config.label,
        type: config.type,
        mode: config.mode,
        metrics
    };
}

app.get('/api/memory', async (req, res) => {
    try {
        const promises = MONITORED_HOSTS.map(config => getMetrics(config));
        const results = await Promise.all(promises);

        // Filter out failed checks
        const data = results.filter(item => item !== null);

        res.json(data);
    } catch (error) {
        console.error('Global error:', error);
        res.status(500).json({ error: 'Failed to retrieve memory metrics' });
    }
});

app.listen(PORT, () => {
    console.log(`Memory Dashboard running on port ${PORT}`);
});
