document.addEventListener("DOMContentLoaded", () => {
  let currentNick = "Guest";
  let currentChannel = "#general";
  let fullTimestampMode = true;
  const users = new Set(["@ChanOp", "+VoicedCat", "Guest"]);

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

    const ss = String(dateObj.getSeconds()).padStart(2, "0");
    const mmm = String(dateObj.getMilliseconds()).padStart(3, "0");

    return `${hh}:${mm}:${ss}:${mmm}`;
  }

  function appendMessage(nick, text, isSystem = false) {
    if (!msgWindow) return;

    const row = document.createElement("div");
    row.className = "msg-line";

    const now = new Date();

    const timeSpan = document.createElement("span");
    timeSpan.className = "msg-time";
    timeSpan.dataset.ts = String(now.getTime());
    timeSpan.textContent = `[${formatTimeParts(now)}]`;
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
    if (!userListEl) return;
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
    if (userCountEl) userCountEl.textContent = String(ordered.length);

    ordered.forEach((u) => {
      const li = document.createElement("li");
      if (u.startsWith("@")) li.className = "op-user";
      else if (u.startsWith("+")) li.className = "voice-user";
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
      const chEl = document.getElementById("activeChannel");
      if (chEl) chEl.textContent = currentChannel;
      if (msgWindow) msgWindow.replaceChildren();
      appendMessage("", `Joined ${currentChannel}`, true);
    } else if (cmd === "/clear") {
      if (msgWindow) msgWindow.replaceChildren();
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
        el.textContent = `[${formatTimeParts(d)}]`;
      });
    });
  }

  if (chatForm) {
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
  }

  // Initial welcome state
  renderUsers();
  appendMessage("", `Connected to ${currentChannel}. Use /nick <name>, /mode +v <nick>, or /join <#channel>.`, true);
});
