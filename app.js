let currentNick = "Guest";
let currentChannel = "#general";
let fullTimestampMode = true;
const users = new Set(["@ChanOp", "+VoicedCat", "Guest"]);

function renderUsers() {
  userListEl.replaceChildren();

  const getRank = (name) => {
    if (name.startsWith("@")) return 0; // @ Ops strictly first
    if (name.startsWith("+")) return 1; // + Voice strictly second
    return 2;                           // Regular users third
  };

  const sorted = Array.from(users).sort((a, b) => {
    const rankDiff = getRank(a) - getRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.localeCompare(b, undefined, { sensitivity: "base" });
  });

  userCountEl.textContent = String(sorted.length);

  sorted.forEach((u) => {
    const li = document.createElement("li");
    if (u.startsWith("@")) li.className = "op-user";
    else if (u.startsWith("+")) li.className = "voice-user";
    li.textContent = u;
    userListEl.appendChild(li);
  });
}

const msgWindow = document.getElementById("messageWindow");
const userListEl = document.getElementById("userList");
const userCountEl = document.getElementById("userCount");
const chatForm = document.getElementById("chatForm");
const msgInput = document.getElementById("msgInput");
const timeToggleBtn = document.getElementById("timeToggle");

function formatTimeParts(dateObj) {
  const hh = String(dateObj.getHours()).padStart(2, "0");
  const mm = String(dateObj.getMinutes()).padStart(2, "0");

  if (!fullTimestampMode) {
    return `${hh}:${mm}`;
  }

  const sss = String(dateObj.getSeconds()).padStart(3, "0");
  const mmm = String(dateObj.getMilliseconds()).padStart(3, "0");

  return `${hh}:${mm}:${sss}:${mmm}`;
}

function renderUsers() {
  userListEl.replaceChildren();

  const ops = [];
  const voiced = [];
  const regular = [];

  users.forEach((u) => {
    if (u.startsWith("@")) ops.push(u);
    else if (u.startsWith("+")) voiced.push(u);
    else regular.push(u);
  });

  ops.sort((a, b) => a.localeCompare(b));
  voiced.sort((a, b) => a.localeCompare(b));
  regular.sort((a, b) => a.localeCompare(b));

  const ordered = [...ops, ...voiced, ...regular];
  userCountEl.textContent = String(ordered.length);

  ordered.forEach((u) => {
    const li = document.createElement("li");
    if (u.startsWith("@")) li.className = "op-user";
    else if (u.startsWith("+")) li.className = "voice-user";
    li.textContent = u;
    userListEl.appendChild(li);
  });
}

function appendMessage(nick, text, isSystem = false) {
  const row = document.createElement("div");
  row.className = "msg-line";

  const now = new Date();
  const perf = performance.now();

  const timeSpan = document.createElement("span");
  timeSpan.className = "msg-time";
  timeSpan.dataset.ts = String(now.getTime());
  timeSpan.dataset.perf = String(perf);
  timeSpan.textContent = `[${formatTimeParts(now, perf)}]`;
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
    const prefix = users.has(`@${oldNick}`) ? "@" : users.has(`+${oldNick}`) ? "+" : "";
    users.delete(`${prefix}${oldNick}`);

    currentNick = parts[1].replace(/[^a-zA-Z0-9_\-\[\]]/g, "").slice(0, 16) || oldNick;
    users.add(`${prefix}${currentNick}`);
    renderUsers();
    appendMessage("", `${oldNick} is now known as ${currentNick}`, true);
  } else if (cmd === "/mode" && parts[1] && parts[2]) {
    const mode = parts[1];
    const target = parts[2].replace(/^[@+]/, "");

    if (mode === "+v" && users.has(target)) {
      users.delete(target);
      users.add(`+${target}`);
      renderUsers();
      appendMessage("", `${currentNick} sets mode +v on ${target}`, true);
    } else if (mode === "-v" && users.has(`+${target}`)) {
      users.delete(`+${target}`);
      users.add(target);
      renderUsers();
      appendMessage("", `${currentNick} sets mode -v on ${target}`, true);
    } else if (mode === "+o" && (users.has(target) || users.has(`+${target}`))) {
      users.delete(target);
      users.delete(`+${target}`);
      users.add(`@${target}`);
      renderUsers();
      appendMessage("", `${currentNick} sets mode +o on ${target}`, true);
    } else if (mode === "-o" && users.has(`@${target}`)) {
      users.delete(`@${target}`);
      users.add(target);
      renderUsers();
      appendMessage("", `${currentNick} sets mode -o on ${target}`, true);
    } else {
      appendMessage("", `Unable to apply mode ${mode} on ${target}`, true);
    }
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

if (timeToggleBtn) {
  timeToggleBtn.addEventListener("click", () => {
    fullTimestampMode = !fullTimestampMode;
    timeToggleBtn.textContent = fullTimestampMode ? "TIME: FULL" : "TIME: SHORT";

    document.querySelectorAll(".msg-time").forEach((el) => {
      const d = new Date(Number(el.dataset.ts));
      const p = Number(el.dataset.perf);
      el.textContent = `[${formatTimeParts(d, p)}]`;
    });
  });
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
