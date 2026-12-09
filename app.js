let currentNick = "Guest";
let currentChannel = "#general";
const users = new Set(["@ChanOp", "Guest"]);

const msgWindow = document.getElementById("messageWindow");
const userListEl = document.getElementById("userList");
const userCountEl = document.getElementById("userCount");
const chatForm = document.getElementById("chatForm");
const msgInput = document.getElementById("msgInput");

function getTimestamp() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const mmm = String(now.getMilliseconds()).padStart(3, "0");

  // Extract sub-millisecond fractional part from performance.now() for nanoseconds (000–999)
  const perf = performance.now();
  const subMs = perf - Math.floor(perf);
  const nnn = String(Math.floor((subMs * 1000000) % 1000)).padStart(3, "0");

  return `${hh}:${mm}:${ss}:${mmm}:${nnn}`;
}

function appendMessage(nick, text, isSystem = false) {
  const row = document.createElement("div");
  row.className = "msg-line";

  const timeSpan = document.createElement("span");
  timeSpan.className = "msg-time";
  timeSpan.textContent = `[${getTimestamp()}]`;
  row.appendChild(timeSpan);

  if (isSystem) {
    const sysSpan = document.createElement("span");
    sysSpan.className = "msg-system";
    sysSpan.textContent = `* ${text}`;
    row.appendChild(sysSpan);
  } else {
    const nickSpan = document.createElement("span");
    nickSpan.className = nick === currentNick ? "msg-nick self" : "msg-nick";
    nickSpan.textContent = `<${nick}>`;

    const textSpan = document.createElement("span");
    textSpan.className = "msg-text";
    textSpan.textContent = text;

    row.append(nickSpan, textSpan);
  }

  msgWindow.appendChild(row);
  msgWindow.scrollTop = msgWindow.scrollHeight;
}

function renderUsers() {
  userListEl.replaceChildren();
  const sorted = Array.from(users).sort();
  userCountEl.textContent = String(sorted.length);

  sorted.forEach((u) => {
    const li = document.createElement("li");
    if (u.startsWith("@")) li.className = "op-user";
    li.textContent = u;
    userListEl.appendChild(li);
  });
}

function handleCommand(raw) {
  const parts = raw.trim().split(/\s+/);
  const cmd = parts[0].toLowerCase();

  if (cmd === "/nick" && parts[1]) {
    const oldNick = currentNick;
    users.delete(oldNick);
    currentNick = parts[1].replace(/[^a-zA-Z0-9_\-\[\]]/g, "").slice(0, 16) || oldNick;
    users.add(currentNick);
    renderUsers();
    appendMessage("", `${oldNick} is now known as ${currentNick}`, true);
  } else if (cmd === "/join" && parts[1]) {
    currentChannel = parts[1].startsWith("#") ? parts[1] : `#${parts[1]}`;
    document.getElementById("activeChannel").textContent = currentChannel;
    msgWindow.replaceChildren();
    appendMessage("", `Joined ${currentChannel}`, true);
  } else if (cmd === "/clear") {
    msgWindow.replaceChildren();
  } else {
    appendMessage("", `Unknown command: ${cmd}`, true);
  }
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const val = msgInput.value.trim();
  if (!val) return;

  if (val.startsWith("/")) {
    handleCommand(val);
  } else {
    appendMessage(currentNick, val, false);
  }

  msgInput.value = "";
});

// Initial welcome state
renderUsers();
appendMessage("", `Connected to ${currentChannel}. Use /nick <name> or /join <#channel>.`, true);
