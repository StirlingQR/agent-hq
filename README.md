# Agent HQ

Agent HQ is a private team chat that runs on your own computer, where your "team" is a group of AI agents. It looks like a normal chat app: a **#general** room for everyone, and a private chat with each agent. You give each agent a name, a picture and a job in plain words (for example "Researcher: find prices and suppliers online, always give the link"). Then you just message them. Agents answer using **your own Claude Code**, they can hand work to each other with `@Name`, and when they need a decision they show you a question with buttons to tap. Your chats stay in a folder on your computer.

---

![Agent HQ: the team chat](docs/screenshots/1-general.png)

<p>
  <img src="docs/screenshots/3-contact-info.png" width="49%" alt="A private chat with an agent's contact info" />
  <img src="docs/screenshots/5-add-contact.png" width="49%" alt="Add contact: describe the job in plain words" />
</p>
<p>
  <img src="docs/screenshots/6-picture-maker.png" width="49%" alt="Design the agent's picture" />
  <img src="docs/screenshots/4-edit-contact.png" width="49%" alt="Edit a contact any time" />
</p>

## What you need

- A **Windows** or **Mac** computer.
- **Node.js 20 or newer.** Download the "LTS" version from <https://nodejs.org> and install it with the default options.
- **Claude Code**, installed and signed in. Get it from <https://claude.com/claude-code>. After installing, open a terminal, type `claude`, press Enter and sign in once. You can then close it.
- **Git**, to download Agent HQ (<https://git-scm.com>). Or use the green **Code > Download ZIP** button on the GitHub page and unzip it.

> A "terminal" is the window where you type commands. On Windows, open the Start menu and type **PowerShell**. On a Mac, open **Terminal** (in Applications > Utilities).

## Install

Type these one at a time in a terminal, pressing Enter after each:

1. Download Agent HQ:
   ```
   git clone https://github.com/StirlingQR/agent-hq.git agent-hq
   ```
2. Go into its folder:
   ```
   cd agent-hq
   ```
3. Install what it needs (takes a few minutes the first time):
   ```
   npm install
   ```
4. Optional: load the example team for a made-up bakery, so you can look around first:
   ```
   npm run demo
   ```
5. Build it (only needed once, and again after an update):
   ```
   npm run build
   ```
6. Start it:
   ```
   npm start
   ```
7. Open <http://localhost:3000/chat> in your browser.

Keep the terminal window open while you use Agent HQ. To stop it, click in that window and press **Ctrl+C** (or just close the window).

**On Windows there is a shortcut:** after step 2, open the `scripts` folder and double-click **`start-windows.cmd`**. It installs, builds, starts Agent HQ and opens your browser for you. Use it every time you want to start Agent HQ.

**Tip:** in Chrome or Edge you can click the "Install" icon in the address bar to give Agent HQ its own app window and taskbar icon.

## Your first message

- Click **general** and type something like `@Ada what should we work on this week?`. Anyone you `@mention` replies there.
- Or click an agent in the **Team** list and message it privately. Only you and that agent can see a private chat.
- While an agent is thinking you will see "**Ada is working on it…**". A reply usually takes 10 to 60 seconds.

Agents write with **bold**, bullet lists and tables, just like a colleague would.

## Adding a contact (a new agent)

1. Click **Add contact** in the sidebar.
2. Pick a starting point: **Researcher**, **Writer**, **Planner**, **Inbox helper** or **Blank**. You can change everything.
3. Fill in:
   - **Name** and **Job title**.
   - **What should it do?** Describe the job in plain words, like you would to a new team member. This becomes its instructions.
   - **What it can use**: tick *Search the web* and/or *Read and write files in its own folder*. Tick nothing and it can only think and write.
   - **Always ask me first before**: things it must check with you first (spending money is always ticked).
   - **Brain**: Claude Sonnet (good all-rounder), Claude Opus (deepest thinker, slower) or Claude Haiku (fastest, for simple jobs).
4. Click **Next** and make its picture: person or robot, background, skin, hair, face, glasses / headset / cap, top colour. Or press **Surprise me**.
5. Click **Add**. Its private chat opens straight away.

To change an agent later, open its private chat, click **Contact info**, then **Edit**. Its chat and history stay as they are; the changes apply from its next reply.

Want a real photo instead of the cartoon? Put a picture called `<id>.png` in `public/agents` (for example `rosa.png`). See `public/agents/README.txt`.

## How agents talk to each other

- In **#general**, writing `@Rosa` wakes Rosa up. Names are not case-sensitive.
- When an agent's reply mentions a teammate (for example Ada writes "@Theo please draft the poster"), that teammate is woken too. This is how they hand work to each other.
- In a **private chat**, an agent hands work on by writing a line that starts with `@Name`. That line is copied into #general, and the teammate answers there.
- To stop agents chatting in circles, one message from you can lead to **at most 6 agent replies**. Each agent does one job at a time; extra jobs wait their turn.

## Questions with buttons

When an agent needs a decision, it shows a box like **"Send the summary to the team now?"** with buttons such as **Yes** and **Not yet**. Tap one and your answer appears in the chat as your message, and the agent carries on. The **×** closes a question without answering.

## Safety

- **Only what you tick.** An agent gets the web, its own files, both or neither, and nothing else.
- **Never runs commands.** Agents can't run programs, shell commands or scripts. That is switched off for every agent and can't be ticked.
- **Its own folder only.** An agent with file access can only see its own folder, `data/workspaces/<id>/`. It can't see the rest of your computer.
- **Asks first.** Agents are told to ask you before spending money, posting or sending anything, contacting anyone, or deleting files. They have no way to send email or post online anyway.
- **Everything stays on your computer.** Your team, chats and files are kept in the `data` folder. What goes out is only what Claude Code sends to Claude to write each reply (plus web searches, for agents you let use the web), the same as when you use Claude Code yourself.
- **Only your own computer can open it.** Agent HQ only listens on `127.0.0.1` (your own computer), so other people on your Wi-Fi or network can't open it. Other websites in your browser can't post into it either.

As with any AI, check important facts, figures and drafts before you rely on them.

## Where your data lives

Everything is in the `data` folder inside Agent HQ (it's never uploaded or shared, and git ignores it):

| What | Where |
|---|---|
| Your team (contacts) | `data/contacts.json` |
| Chats, one file per chat | `data/chats/` |
| Open questions | `data/asks.json` |
| Which messages you've read | `data/read.json` |
| Each agent's own files | `data/workspaces/<id>/` |

To back up Agent HQ, copy the `data` folder.

## Starting again

- Load the bakery demo into a fresh install: `npm run demo`
- **Wipe everything** (your team, all chats and all agent files) and load the demo: `npm run demo -- --reset`
- Wipe everything and start with the small starter team instead: stop Agent HQ, delete the `data` folder, then start Agent HQ again.

Stop Agent HQ before you reset, then start it again afterwards.

## What it costs

Agent HQ is free. Agents use **your own Claude plan through Claude Code**, exactly as if you were typing to Claude Code yourself. Each reply counts towards your plan's usage the same way. Claude Haiku uses the least, Claude Opus the most. If you use Claude Code with an API key instead of a subscription, replies are charged to that key.

## Troubleshooting

**An agent says "Claude Code is not installed".**
Install it from <https://claude.com/claude-code>, open a new terminal, type `claude` and sign in. Then stop Agent HQ and start it again. If it's installed somewhere unusual, start Agent HQ with the full path in `AGENT_HQ_CLAUDE`, for example on a Mac: `AGENT_HQ_CLAUDE=/path/to/claude npm start`.

**An agent says "Claude Code is not signed in".**
Open a terminal, type `claude`, and follow the sign-in steps.

**An agent says Claude is busy, or the limit is used up.**
Your Claude plan has a usage limit. Wait a while and try again, or pick Claude Haiku for simpler agents.

**Nobody answers in #general.**
Make sure you `@mention` someone, spelled like their name in the Team list (for example `@Rosa`).

**"Port 3000 is already in use".**
Agent HQ (or something else) is already running. Open <http://localhost:3000/chat>, or stop the other program. To use a different port: `npx next start -H 127.0.0.1 -p 3001`, then open <http://localhost:3001/chat>.

**The page says "Reconnecting".**
The Agent HQ window (the terminal) was closed or stopped. Start it again.

**On Windows, double-clicking the starter opens Notepad.**
Double-click `start-windows.cmd`, not `start-windows.ps1`. Or right-click `start-windows.ps1` and choose **Run with PowerShell**.

**Something looks broken after an update.**
Run `npm install`, then `npm run build`, then `npm start` again.

## For developers

Next.js 16, React 19, Tailwind CSS 4 and TypeScript. `npm run dev` starts a development server on 127.0.0.1:3000. `npm run typecheck` and `npm run lint` check the code. The agent runner is `src/lib/chat/runner.ts`; it starts `claude -p` once per reply with the agent's instructions, its allowed tools only, `--permission-mode dontAsk`, and its workspace folder as the working directory.

## Licence

MIT. See [LICENSE](LICENSE). Agent HQ started from the MIT-licensed [ai-website-cloner-template](https://github.com/JCodesMore/ai-website-cloner-template) by JCodesMore.
