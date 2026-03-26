# Lead Sniper Workflow

This is an automated workflow built for **n8n** that tracks high-value GitHub users who star a specific repository, enriches their profile, uses an AI model to generate a custom pitch, and sends a notification to Slack or Discord.

## Features ✨
- **Polling / Trigger**: Runs every 5 minutes automatically.
- **Deduplication**: Remembers previously processed users utilizing n8n's Static Workflow Data. Ensure zero duplicate pings.
- **Enrichment**: Extracts profile metrics (followers, public repos, bio, company) for every new stargazer.
- **Smart Filtering**: Filters users strictly where `followers > 100` OR `public_repos > 50`.
- **Intelligent Rate Limiting**: The Enrichment phase batches API calls (1 per 2 seconds) to avoid GitHub rate limit errors, and checks `X-RateLimit-Remaining` to ensure safety limits are respected.
- **AI Analysis**: Automatically drafts a compelling 1-line personalized sales pitch utilizing OpenAI / LLMs.
- **Flexible Webhook Output**: Posts an aesthetically formatted Markdown payload containing the lead info directly to a Discord or Slack Webhook.

## Setup Instructions 🚀

**1. Import Workflow:**
1. Open n8n.
2. Click on **Add Workflow**.
3. In the top right, select **Workflow -> Import from File** and select `Lead_Sniper_Workflow.json`.
   > Alternatively, copy the contents of `Lead_Sniper_Workflow.json` and paste it directly into your n8n canvas!

**2. Configure Credentials:**
1. **Fetch Stargazers Node & Enrich Profile Node:**
   - Double-click each node and replace `YOUR_GITHUB_TOKEN` in the Headers section with your actual GitHub Personal Access Token (`ghp_...`).
   - *Optional:* You can also create an overarching n8n GitHub API Credential and assign it to the nodes instead of manually typing the variable.
2. **AI Pitch Generator Node:**
   - Assign your OpenAI Connection credentials to this node. Ensure you have an active API key to allow prompt processing.
3. **Notify Discord / Slack Node:**
   - Double-click the node and paste your Webhook URL replacing `YOUR_DISCORD_OR_SLACK_WEBHOOK_URL`.
   - The JSON body dynamically sends `"content"` (for Discord) and `"text"` (for Slack) simultaneously to ensure compatibility with either webhook format natively.

**3. Run and Monitor:**
1. Select **Execute Workflow** at the bottom to test it manually. 
2. Remember that on your first run, it's going to grab the first chunk of stargazers.
3. Once satisfied, click the switch on the top right to make the workflow **Active**. This initiates 5-minute automated polling indefinitely.

## Requirements 🛠️
- An active n8n instance (Cloud or Self-Hosted)
- GitHub Personal Access Token (PAT)
- Slack or Discord Webhook URL
- OpenAI API credentials
