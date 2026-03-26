import fs from 'fs';
import path from 'path';
import 'dotenv/config';

// Ensure all environment variables are present
const { GITHUB_TOKEN, OPENAI_API_KEY, WEBHOOK_URL } = process.env;

if (!GITHUB_TOKEN) console.warn('⚠️ Missing GITHUB_TOKEN - Unauthenticated GitHub requests have strict rate limits!');
if (!OPENAI_API_KEY) console.error('❌ Missing OPENAI_API_KEY - AI parsing will fail!');
if (!WEBHOOK_URL) console.error('❌ Missing WEBHOOK_URL - Notifications will fail!');

// App Configuration
const TARGET_REPO = 'n8n-io/n8n';  // <--- Target Repository
const POLLING_INTERVAL = 5 * 60 * 1000;  // 5 Minutes (in milliseconds)
const STATE_FILE = path.join(process.cwd(), 'processed_users.json');

// Helper to delay execution
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Load processed users from file (Deduplication)
async function loadProcessedUsers() {
    if (fs.existsSync(STATE_FILE)) {
        try {
            return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        } catch (e) {
            console.error('Failed to parse state file, resetting state.');
        }
    }
    return [];
}

// Save processed users to file
function saveProcessedUser(username, processedList) {
    processedList.push(username);
    // Truncate to save space if it gets too large
    if (processedList.length > 5000) {
        processedList = processedList.slice(-5000);
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(processedList, null, 2));
}

// STEP 1: Fetch Stargazers
async function fetchStargazers() {
    console.log(`[🔍] Polling Stargazers for: ${TARGET_REPO}`);
    const headers = { 'Accept': 'application/vnd.github.v3+json' };
    if (GITHUB_TOKEN) headers['Authorization'] = `Bearer ${GITHUB_TOKEN}`;

    const res = await fetch(`https://api.github.com/repos/${TARGET_REPO}/stargazers?per_page=30`, { headers });
    if (!res.ok) throw new Error(`GitHub API Error: ${res.statusText}`);
    
    return await res.json();
}

// STEP 2: Enrich Profile & Handle Rate Limits
async function enrichProfile(username) {
    const headers = { 'Accept': 'application/vnd.github.v3+json' };
    if (GITHUB_TOKEN) headers['Authorization'] = `Bearer ${GITHUB_TOKEN}`;

    const res = await fetch(`https://api.github.com/users/${username}`, { headers });
    
    // Step 6: Rate limit handling check
    const rateLimitRemaining = res.headers.get('x-ratelimit-remaining');
    if (rateLimitRemaining !== null && parseInt(rateLimitRemaining) < 10) {
        console.warn(`[⚠️] RATE LIMIT LOW: ${rateLimitRemaining} requests remaining! Pausing for 60 seconds...`);
        await sleep(60000); // Wait 1 minute if limit is dangerously low
    }

    if (!res.ok) {
        console.log(`[❌] Failed to fetch profile for ${username}: ${res.statusText}`);
        return null;
    }
    
    return await res.json();
}

// STEP 4: AI Analysis
async function generatePitch(bio, company) {
    const prompt = `Generate a short, 1-line personalized sales pitch explaining why we should reach out to this GitHub user based on their bio and company.\nBio: ${bio || 'none'}\nCompany: ${company || 'none'}`;
    
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${OPENAI_API_KEY}`
        },
        body: JSON.stringify({
            model: 'gpt-3.5-turbo',
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 60
        })
    });

    if (!res.ok) {
        const error = await res.json();
        console.error(`[❌] OpenAI Error:`, error);
        return 'Could not generate AI pitch.';
    }

    const data = await res.json();
    return data.choices && data.choices[0] ? data.choices[0].message.content.trim() : 'No pitch generated.';
}

// STEP 5: Output to Webhook
async function sendToDiscordSlack(user, pitch) {
    const message = `🚀 *High-Value Lead Detected!*\n\n👤 *Name:* ${user.name || 'N/A'}\n💻 *Username:* ${user.login}\n🏢 *Company:* ${user.company || 'N/A'}\n🧠 *Bio:* ${user.bio || 'N/A'}\n📊 *Followers:* ${user.followers}\n📦 *Public Repos:* ${user.public_repos}\n\n🎯 *AI Pitch:*\n${pitch}`;

    const payload = {
        content: message, // For Discord
        text: message     // For Slack
    };

    const res = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (res.ok) {
        console.log(`[🎯] Success! Sent notification for lead: ${user.login}`);
    } else {
        console.error(`[❌] Webhook Error:`, res.statusText);
    }
}

// Main Workflow Engine
async function runWorkflow() {
    console.log('\n=======================================');
    console.log(`[🚀] Starting Lead Sniper Workflow...`);
    
    let processedUsers = await loadProcessedUsers();

    try {
        const stargazers = await fetchStargazers();
        
        for (const stargazer of stargazers) {
            const username = stargazer.login;

            // Trigger Step: Detect NEW stargazers only
            if (processedUsers.includes(username)) continue;

            console.log(`\n[🔍] Found new Stargazer: ${username}`);
            
            // Step 6: Rate limit handling (Wait 2 seconds between profile requests)
            await sleep(2000);

            // Step 2: Enrichment
            const profile = await enrichProfile(username);
            if (!profile) continue;

            // Step 3: Filter High-Value Logic
            if (profile.followers > 100 || profile.public_repos > 50) {
                console.log(`[⭐] High-Value Lead! Followers: ${profile.followers}, Repos: ${profile.public_repos}`);

                // Step 4: AI Analysis
                const pitch = await generatePitch(profile.bio, profile.company);
                
                // Step 5: Output
                await sendToDiscordSlack(profile, pitch);
            } else {
                console.log(`[-] Did not pass High-Value criteria. Skipping...`);
            }

            // Immediately track user as processed to prevent duplicates next cycle
            saveProcessedUser(username, processedUsers);
        }

    } catch (e) {
        console.error('[❗] Critical Workflow Error:', e.message);
    }

    console.log(`[💤] Workflow iteration complete. Sleeping for 5 minutes...\n`);
}

// Bootstrap
if (OPENAI_API_KEY && WEBHOOK_URL) {
    runWorkflow(); // Run immediately over the first batch
    setInterval(runWorkflow, POLLING_INTERVAL); // Then begin polling
} else {
    console.error('Missing configuration! The script halted.');
}
