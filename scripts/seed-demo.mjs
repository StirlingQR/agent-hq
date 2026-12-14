// Fills data/ with a made-up example team for a fictional small business, "Northfield Bakery", so you can see how
// Agent HQ looks before you set up your own team. Everything here is invented: no real people or businesses.
//
//   npm run demo             load the demo (only if there are no chats yet)
//   npm run demo -- --reset  wipe data/ completely (your team, chats and agent folders) and load the demo
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.resolve(process.env.AGENT_HQ_DATA_DIR || path.join(root, "data"));
const CHATS = path.join(DATA, "chats");
const reset = process.argv.includes("--reset");

const hasChats = existsSync(CHATS) && readdirSync(CHATS).some((f) => f.endsWith(".jsonl"));
if (hasChats && !reset) {
  console.log("data/ already has chats in it, so the demo was not loaded (nothing was changed).");
  console.log("To wipe everything in data/ and load the demo instead, run:  npm run demo -- --reset");
  process.exit(1);
}
if (reset) {
  // Only ever the data folder of this project.
  if (path.basename(DATA) !== "data" && !process.env.AGENT_HQ_DATA_DIR) throw new Error("Unexpected data folder: " + DATA);
  rmSync(DATA, { recursive: true, force: true });
  console.log("Wiped " + DATA);
}
mkdirSync(CHATS, { recursive: true });

const pic = (p) => ({ type: "person", bg: "#CDEBE3", skin: "#E8B48F", hair: "short", hairC: "#3B2A20", face: "smile", extra: "none", shirt: "#0F766E", ...p });
const ASK = ["spend", "public", "customers"];
const startedAt = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();

const contacts = {
  owner: { name: "You", role: "Owner, Northfield Bakery", picture: pic({ bg: "#FBEFB3", hair: "bun", hairC: "#3B2A20", shirt: "#495057" }) },
  contacts: [
    {
      id: "ada", name: "Ada", role: "Chief of Staff", initials: "AD", color: "#d9480f", model: "sonnet",
      does: "Be my right hand at Northfield Bakery. Turn what I ask for into clear next steps, hand each step to the right teammate with @name, check the work comes back, and give me short summaries. Ask me before anything is promised to a customer.",
      canUse: ["files"], asksFirst: [...ASK, "delete"], addedAt: startedAt,
      picture: pic({ type: "robot", bg: "#FDE2CC", extra: "headset", shirt: "#E8590C" }),
    },
    {
      id: "rosa", name: "Rosa", role: "Researcher", initials: "RO", color: "#2f9e44", model: "sonnet",
      does: "Find facts, prices, suppliers and local competitors online for the bakery. Always give the source link. Keep answers under 10 lines, with a table when comparing things.",
      canUse: ["web"], asksFirst: ASK, addedAt: startedAt,
      picture: pic({ bg: "#CDEBE3", skin: "#C58C68", hair: "long", hairC: "#16181D", face: "calm", extra: "glasses", shirt: "#2F9E44" }),
    },
    {
      id: "theo", name: "Theo", role: "Writer", initials: "TH", color: "#1c7ed6", model: "sonnet",
      does: "Write shop posters, social posts and customer emails in a warm, friendly, plain voice. Give me drafts to check; never post or send anything yourself.",
      canUse: ["files"], asksFirst: ASK, addedAt: startedAt,
      picture: pic({ bg: "#DCE3F7", skin: "#F2C9A8", hair: "short", hairC: "#B5532C", face: "grin", shirt: "#1C7ED6" }),
    },
    {
      id: "pip", name: "Pip", role: "Planner", initials: "PI", color: "#ae3ec9", model: "haiku",
      does: "Break big jobs into small steps with dates, hand each step to the right teammate with @name in #general, and keep a short, up-to-date plan.",
      canUse: ["files"], asksFirst: ASK, addedAt: startedAt,
      picture: pic({ bg: "#EEE1F5", skin: "#9C6B4E", hair: "short", hairC: "#16181D", extra: "cap", shirt: "#AE3EC9" }),
    },
    {
      id: "bea", name: "Bea", role: "Bookkeeper", initials: "BE", color: "#0c8599", model: "sonnet",
      does: "Keep an eye on the bakery's money: costs per loaf, prices, cash flow and what things will really cost. Show the sums in a small table and say what you assumed.",
      canUse: ["files"], asksFirst: [...ASK, "delete"], addedAt: startedAt,
      picture: pic({ bg: "#E4E4E0", skin: "#6B4632", hair: "bun", hairC: "#16181D", extra: "glasses", shirt: "#0F766E" }),
    },
  ],
};

// Times: yesterday morning and afternoon, then this morning.
const day = 24 * 3600 * 1000;
const base = new Date();
base.setHours(0, 0, 0, 0);
const yesterday = (h, m) => base.getTime() - day + (h * 60 + m) * 60_000;
const today = (h, m) => Math.min(base.getTime() + (h * 60 + m) * 60_000, Date.now() - 60_000 + m * 1000);

let n = 0;
const msg = (channel, author, at, text) => ({ id: `${at.toString(36)}-demo${String(n++).padStart(2, "0")}`, channel, author, text, at });

const general = [
  msg("general", "you", yesterday(9, 2), "Morning all! I'd like to start a weekly **sourdough subscription** in January. @Ada can you get the team going on it?"),
  msg("general", "ada", yesterday(9, 4), [
    "On it. Here's who does what:",
    "",
    "- @Rosa: check what other bakeries nearby charge for bread subscriptions",
    "- @Bea: work out what one loaf really costs us, so we price it right",
    "- @Pip: draft a simple launch timeline",
    "- @Theo: once the price is agreed, write the announcement",
    "",
    "I'll pull it together for you by tomorrow morning.",
  ].join("\n")),
  msg("general", "rosa", yesterday(9, 21), [
    "Here's what I found for bread subscriptions within about 15 miles:",
    "",
    "| Bakery | What you get | Price per week | Delivery |",
    "|---|---|---|---|",
    "| Millstone Bread Co. | 1 sourdough, 800g | £5.50 | Collect only |",
    "| The Crusty Fox | Choice of 2 loaves | £9.00 | £1.50 extra |",
    "| Hartley's Kitchen | 1 seeded sourdough | £6.25 | Free within 3 miles |",
    "",
    "Most ask for a **4-week minimum**. @Bea this should help with pricing.",
  ].join("\n")),
  msg("general", "bea", yesterday(9, 38), [
    "Thanks @Rosa. One 800g sourdough costs us about **£1.85** (flour, starter, energy and the paper bag).",
    "",
    "- At **£6.00 a week** we keep about £4.15 per loaf before staff time",
    "- Suggest also offering **£22 for 4 weeks**, paid upfront",
    "- 30 members would bring in roughly **£720 a month**",
  ].join("\n")),
  msg("general", "pip", yesterday(9, 52), [
    "Draft timeline for a mid-January start, collection only, up to 40 loaves:",
    "",
    "1. **First week of January**: agree the final price",
    "2. **Two days later**: sign-up sheet and window poster ready",
    "3. **End of that week**: announce in the shop and on social media",
    "4. **The Saturday after**: first loaves collected",
    "",
    "@Theo you're up for the poster and the post once the price is agreed.",
  ].join("\n")),
  msg("general", "theo", yesterday(9, 55), "Got it. I'll have the announcement ready as soon as the price is agreed."),
  msg("general", "bea", yesterday(14, 6), "@Rosa could you check whether the other bakeries take payment upfront or week by week?"),
  msg("general", "rosa", yesterday(14, 11), "Two of the three take **4 weeks upfront**. Hartley's Kitchen charges weekly by card and lets people pause for holidays, which their customers seem to like."),
  msg("general", "you", today(8, 15), "Love it. £6 a week, or £22 for four weeks upfront. @Theo go ahead with the announcement."),
  msg("general", "theo", today(8, 18), [
    "Here's the draft:",
    "",
    "> **Join the Saturday Sourdough Club!**",
    "> A fresh 800g sourdough, baked that morning and waiting for you every Saturday.",
    "> **£6 a week**, or **£22 for four weeks**. Ask at the counter to sign up.",
    "",
    "I kept it short so it works on the window poster too.",
  ].join("\n")),
];

const dmAda = [
  msg("dm-ada", "you", yesterday(8, 50), "Ada, quick one before I post in general: what do you need from me to get a bread subscription going?"),
  msg("dm-ada", "ada", yesterday(8, 51), [
    "Just three things:",
    "",
    "1. How many **extra loaves** we can bake on a Saturday",
    "2. **Delivery** or **collection only**",
    "3. Your **start date**",
    "",
    "Everything else I'll hand out to the team.",
  ].join("\n")),
  msg("dm-ada", "you", yesterday(8, 58), "About 40 extra loaves, collection only to start, and mid-January."),
  msg("dm-ada", "ada", yesterday(8, 59), [
    "Perfect, that keeps it simple. I've passed it on:",
    "",
    "@Pip please draft a launch timeline for a mid-January start, collection only, up to 40 loaves.",
    "",
    "Post the idea in #general when you're ready and I'll get everyone else going.",
  ].join("\n")),
];

const dmBea = [
  msg("dm-bea", "you", yesterday(13, 58), "Bea, what would the subscription mean for cash in January?"),
  msg("dm-bea", "bea", yesterday(14, 5), [
    "Quick view for January, if **30 people** join and pay for 4 weeks upfront:",
    "",
    "| | Amount |",
    "|---|---|",
    "| Money in (30 × £22) | £660 |",
    "| Extra ingredients (120 loaves) | £222 |",
    "| Bags and labels | £36 |",
    "| **Left over** | **£402** |",
    "",
    "The money lands in the first week, which helps after the quiet weeks after the holidays.",
    "",
    "@Rosa could you check whether the other bakeries take payment upfront or week by week?",
  ].join("\n")),
];

const write = (file, value) => writeFileSync(path.join(DATA, file), JSON.stringify(value, null, 2), "utf8");
const writeChat = (id, list) => writeFileSync(path.join(CHATS, `${id}.jsonl`), list.map((m) => JSON.stringify(m)).join("\n") + "\n", "utf8");

write("contacts.json", contacts);
writeChat("general", general);
writeChat("dm-ada", dmAda);
writeChat("dm-bea", dmBea);
write("asks.json", {
  nextId: 2,
  asks: [{ id: 1, owner: "theo", channel: "general", question: "Shall I make this the window poster too?", options: ["Yes, use it", "Make it shorter"], at: today(8, 18) + 1000 }],
});
write("read.json", {});
for (const c of contacts.contacts) mkdirSync(path.join(DATA, "workspaces", c.id), { recursive: true });

console.log("Loaded the Northfield Bakery demo: 5 agents, 3 chats and 1 open question.");
console.log("Start Agent HQ (npm start) and open http://localhost:3000/chat");
