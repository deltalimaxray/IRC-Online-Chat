document.addEventListener("DOMContentLoaded", () => {
let currentNick = "Guest";
let currentChannel = "#general";
let fullTimestampMode = true;
let socket = null;
let showingIframe = false;

const memMeterEl = document.getElementById("memMeter");
const blobBtn = document.getElementById("blobBtn");

function updateMemoryMeter() {
  if (!memMeterEl) return;
  const raw = localStorage.getItem(MEMORY_KEY) || "";
  const bytes = new TextEncoder().encode(raw).length;
  const kb = (bytes / 1024).toFixed(2);
  memMeterEl.textContent = `MEM: ${kb} KB`;
}

async function exportPortableBlob() {
  try {
    // Gather active CSS and JS directly from the current page
    let cssText = "";
    const linkEl = document.querySelector('link[rel="stylesheet"]');
    if (linkEl && linkEl.href) {
      const res = await fetch(linkEl.href);
      if (res.ok) cssText = await res.text();
    }

    let jsText = "";
    const scriptEl = document.querySelector('script[src]');
    if (scriptEl && scriptEl.src) {
      const res = await fetch(scriptEl.src);
      if (res.ok) jsText = await res.text();
    }

    // Snapshot current memory log into the standalone HTML bundle
    const savedState = localStorage.getItem(MEMORY_KEY) || "{}";
    const clone = document.documentElement.cloneNode(true);

    // Inline CSS & JS so the single HTML file works 100% offline
    const clonedLink = clone.querySelector('link[rel="stylesheet"]');
    if (clonedLink && cssText) {
      const styleTag = document.createElement("style");
      styleTag.textContent = cssText;
      clonedLink.replaceWith(styleTag);
    }

    const clonedScript = clone.querySelector('script[src]');
    if (clonedScript && jsText) {
      const seedScript = document.createElement("script");
      seedScript.textContent = `if (!localStorage.getItem("${MEMORY_KEY}")) { localStorage.setItem("${MEMORY_KEY}", ${JSON.stringify(savedState)}); }\n${jsText}`;
      clonedScript.replaceWith(seedScript);
    }

    const fullHtml = "<!DOCTYPE html>\n" + clone.outerHTML;
    const blob = new Blob([fullHtml], { type: "text/html;charset=utf-8" });
    const sizeKb = (blob.size / 1024).toFixed(2);

    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cat-irc-portable-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(a.href);

    appendMessage("", `Exported standalone single-file HTML blob (${sizeKb} KB).`, true);
  } catch (err) {
    appendMessage("", `Blob export notice: ${err.message}`, true);
  }
}

if (blobBtn) {
  blobBtn.addEventListener("click", exportPortableBlob);
}
  
const modeToggleBtn = document.getElementById("modeToggle");
const localWorkspace = document.getElementById("localWorkspace");
const efnetFrameWrap = document.getElementById("efnetFrameWrap");
const quickConnectBtn = document.getElementById("quickConnectBtn");
if (quickConnectBtn) {
  quickConnectBtn.addEventListener("click", () => {
    const url = document.getElementById("wsUrlInput").value.trim();
    const nick = document.getElementById("nickInput").value.trim();
    const chan = document.getElementById("chanInput").value.trim();
    if (url) connectLive(url, nick, chan);
  });
}
  const users = new Set(["@ChanOp", "+VoicedCat", "Guest"]);

  const msgWindow = document.getElementById("messageWindow");
  const userListEl = document.getElementById("userList");
  const userCountEl = document.getElementById("userCount");
  const chatForm = document.getElementById("chatForm");
  const msgInput = document.getElementById("msgInput");
  const timeToggleBtn = document.getElementById("timeToggle");
  const connStatusEl = document.getElementById("connStatus");
  const activeChannelEl = document.getElementById("activeChannel");

  function setStatus(label, isLive = false) {
    if (!connStatusEl) return;
    connStatusEl.textContent = label;
    connStatusEl.style.color = isLive ? "#23EA57" : "#FFD30A";
    connStatusEl.style.borderColor = isLive ? "#23EA57" : "#FFD30A";
  }

  function formatTimeParts(dateObj) {
    const hh = String(dateObj.getHours()).padStart(2, "0");
    const mm = String(dateObj.getMinutes()).padStart(2, "0");
    if (!fullTimestampMode) return `${hh}:${mm}`;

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

  function sendRaw(line) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(`${line}\r\n`);
      return true;
    }
    return false;
  }

  function connectLive(wsUrl, nickArg, chanArg) {
    if (socket) {
      socket.close();
      socket = null;
    }

    if (nickArg) currentNick = nickArg;
    if (chanArg) currentChannel = chanArg.startsWith("#") ? chanArg : `#${chanArg}`;
    if (activeChannelEl) activeChannelEl.textContent = currentChannel;

    setStatus("CONNECTING...", false);
    appendMessage("", `Connecting to ${wsUrl} as ${currentNick}...`, true);

    try {
      socket = new WebSocket(wsUrl);
    } catch (err) {
      setStatus("LOCAL RING READY", false);
      appendMessage("", `WebSocket error: ${err.message}`, true);
      return;
    }

    socket.addEventListener("open", () => {
      setStatus("LIVE IRC", true);
      sendRaw(`NICK ${currentNick}`);
      sendRaw(`USER ${currentNick} 0 * :GitHub Pages WebIRC`);
    });

    socket.addEventListener("message", (event) => {
      const lines = String(event.data).split("\r\n");
      for (const line of lines) {
        if (!line) continue;

        if (line.startsWith("PING ")) {
          sendRaw(`PONG ${line.slice(5)}`);
          continue;
        }

        // Welcome numeric 001 -> auto-join target channel
        if (line.includes(" 001 ")) {
          users.clear();
          users.add(currentNick);
          renderUsers();
          sendRaw(`JOIN ${currentChannel}`);
        }

        // 353 NAMES reply -> populate user sidebar
        const namesMatch = line.match(/ 353 [^ ]+ [@=*] (#[^ ]+) :(.+)$/);
        if (namesMatch) {
          namesMatch[2].trim().split(/\s+/).forEach((n) => users.add(n));
          renderUsers();
          continue;
        }

        // Standard PRIVMSG
        const privMatch = line.match(/^:([^!]+)!.* PRIVMSG ([^ ]+) :(.+)$/);
        if (privMatch) {
          const sender = privMatch[1];
          const target = privMatch[2];
          let body = privMatch[3];

          if (body.startsWith("\x01ACTION ") && body.endsWith("\x01")) {
            appendMessage("", `${sender} ${body.slice(8, -1)}`, true);
          } else if (target === currentNick) {
            appendMessage(`[PM] ${sender}`, body, false);
          } else {
            appendMessage(sender, body, false);
          }
          continue;
        }

        // JOIN / PART / QUIT events
        const joinMatch = line.match(/^:([^!]+)!.* JOIN :?(#[^ ]+)/);
        if (joinMatch) {
          users.add(joinMatch[1]);
          renderUsers();
          appendMessage("", `${joinMatch[1]} joined ${joinMatch[2]}`, true);
          continue;
        }

        const partMatch = line.match(/^:([^!]+)!.* (PART|QUIT)/);
        if (partMatch) {
          const leaver = partMatch[1];
          users.delete(leaver);
          users.delete(`@${leaver}`);
          users.delete(`+${leaver}`);
          renderUsers();
          appendMessage("", `${leaver} left (${partMatch[2]})`, true);
        }
      }
    });

    socket.addEventListener("close", () => {
      setStatus("DISCONNECTED", false);
      appendMessage("", "Connection closed. Back in local mode.", true);
      socket = null;
    });

    socket.addEventListener("error", () => {
      appendMessage("", "WebSocket connection failed (check wss:// URL or gateway CORS/TLS).", true);
    });
  }

  function handleCommand(raw) {
    const parts = raw.trim().split(/\s+/);
    const cmd = parts[0].toLowerCase();

    if (cmd === "/help") {
      appendMessage("", "Commands: /connect <wss://url> [nick] [#chan], /disconnect, /join <#chan>, /part, /nick <name>, /me <action>, /msg <nick> <text>, /mode <+v|-v|+o|-o> <nick>, /topic <text>, /whois <nick>, /kick <nick>, /clear", true);
    } else if (cmd === "/connect" && parts[1]) {
      connectLive(parts[1], parts[2], parts[3]);
    } else if (cmd === "/disconnect") {
      if (socket) socket.close();
      else appendMessage("", "Not currently connected to a live server.", true);
    } else if (cmd === "/nick" && parts[1]) {
      const oldNick = currentNick;
      const prefix = users.has(`@${oldNick}`) ? "@" : users.has(`+${oldNick}`) ? "+" : "";
      users.delete(`${prefix}${oldNick}`);

      currentNick = parts[1].replace(/[^a-zA-Z0-9_\-\[\]]/g, "").slice(0, 16) || oldNick;
      users.add(`${prefix}${currentNick}`);
      sendRaw(`NICK ${currentNick}`);
      renderUsers();
      appendMessage("", `${oldNick} is now known as ${currentNick}`, true);
    } else if (cmd === "/me" && parts.length > 1) {
      const actionText = raw.trim().slice(4);
      sendRaw(`PRIVMSG ${currentChannel} :\x01ACTION ${actionText}\x01`);
      appendMessage("", `${currentNick} ${actionText}`, true);
    } else if (cmd === "/msg" && parts[1] && parts.length > 2) {
      const target = parts[1];
      const pmText = parts.slice(2).join(" ");
      sendRaw(`PRIVMSG ${target} :${pmText}`);
      appendMessage(`-> ${target}`, pmText, false);
    } else if (cmd === "/topic" && parts.length > 1) {
      const topicText = raw.trim().slice(7);
      sendRaw(`TOPIC ${currentChannel} :${topicText}`);
      if (activeChannelEl) activeChannelEl.textContent = `${currentChannel} — ${topicText}`;
      appendMessage("", `${currentNick} changed topic to: ${topicText}`, true);
    } else if (cmd === "/whois" && parts[1]) {
      const target = parts[1].replace(/^[@+]/, "");
      sendRaw(`WHOIS ${target}`);
      const role = users.has(`@${target}`) ? "Channel Operator (@)" : users.has(`+${target}`) ? "Voiced (+v)" : "Regular User";
      appendMessage("", `[WHOIS ${target}] Channel: ${currentChannel} | Role: ${role}`, true);
    } else if (cmd === "/kick" && parts[1]) {
      const target = parts[1].replace(/^[@+]/, "");
      const reason = parts.slice(2).join(" ") || "Removed by operator";
      sendRaw(`KICK ${currentChannel} ${target} :${reason}`);
      users.delete(target);
      users.delete(`@${target}`);
      users.delete(`+${target}`);
      renderUsers();
      appendMessage("", `${target} was kicked from ${currentChannel} (${reason})`, true);
    } else if (cmd === "/part") {
      sendRaw(`PART ${currentChannel}`);
      users.clear();
      renderUsers();
      appendMessage("", `Left ${currentChannel}`, true);
    } else if (cmd === "/mode" && parts[1] && parts[2]) {
      const mode = parts[1];
      const target = parts[2].replace(/^[@+]/, "");
      sendRaw(`MODE ${currentChannel} ${mode} ${target}`);

      if (mode === "+v" && users.has(target)) {
        users.delete(target);
        users.add(`+${target}`);
        renderUsers();
appendMessage("", ${currentNick} sets mode +v on ${target}, true);
} else if (mode === "-v" && users.has(+${target})) {
users.delete(+${target});
users.add(target);
renderUsers();
appendMessage("", ${currentNick} sets mode -v on ${target}, true);
} else if (mode === "+o" && (users.has(target) || users.has(+${target}))) {
users.delete(target);
users.delete(+${target});
users.add(@${target});
renderUsers();
appendMessage("", ${currentNick} sets mode +o on ${target}, true);
} else if (mode === "-o" && users.has(@${target})) {
users.delete(@${target});
users.add(target);
renderUsers();
appendMessage("", ${currentNick} sets mode -o on ${target}, true);
} else {
appendMessage("", Mode ${mode} sent for ${target}, true);
}
} else if (cmd === "/join" && parts[1]) {
currentChannel = parts[1].startsWith("#") ? parts[1] : #${parts[1]};
if (activeChannelEl) activeChannelEl.textContent = currentChannel;
msgWindow.replaceChildren();
sendRaw(JOIN ${currentChannel});
appendMessage("", Joined ${currentChannel}, true);
} else if (cmd === "/clear") {
msgWindow.replaceChildren();
} else {
appendMessage("", Unknown command: ${cmd}. Type /help for commands., true);
}
}
if (timeToggleBtn) {
  if (quickConnectBtn) {
  quickConnectBtn.addEventListener("click", () => {
    const urlEl = document.getElementById("wsUrlInput");
    const nickEl = document.getElementById("nickInput");
    const chanEl = document.getElementById("chanInput");

    const url = urlEl ? urlEl.value.trim() : "";
    const nick = nickEl ? nickEl.value.trim() : "";
    const chan = chanEl ? chanEl.value.trim() : "";

    // Automatically switch back to local terminal view when connecting via WebSocket
    if (showingIframe && modeToggleBtn) modeToggleBtn.click();
    if (url && typeof connectLive === "function") {
      connectLive(url, nick, chan);
    }
  });
}
if (modeToggleBtn && localWorkspace && efnetFrameWrap) {
  modeToggleBtn.addEventListener("click", () => {
    showingIframe = !showingIframe;
    localWorkspace.style.display = showingIframe ? "none" : "flex";
    if (chatForm) chatForm.style.display = showingIframe ? "none" : "flex";
    efnetFrameWrap.style.display = showingIframe ? "block" : "none";
    modeToggleBtn.textContent = showingIframe ? "VIEW: LOCAL TERMINAL" : "VIEW: EFNET IFRAME";
    setStatus(showingIframe ? "EFNET WEBCHAT" : "LOCAL RING READY", showingIframe);
  });
}
timeToggleBtn.addEventListener("click", () => {
fullTimestampMode = !fullTimestampMode;
timeToggleBtn.textContent = fullTimestampMode ? "TIME: FULL" : "TIME: SHORT";
document.querySelectorAll(".msg-time").forEach((el) => {
const d = new Date(Number(el.dataset.ts));
el.textContent = [${formatTimeParts(d)}];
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
sendRaw(PRIVMSG ${currentChannel} :${val});
appendMessage(currentNick, val, false);
}
msgInput.value = "";
});
}
const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2 MB strict ceiling

function flushAndDownloadArchive() {
  const archivePayload = JSON.stringify({
    channel: currentChannel,
    nick: currentNick,
    flushedAt: new Date().toISOString(),
    count: memoryState.logs.length,
    logs: memoryState.logs
  }, null, 2);

  const blob = new Blob([archivePayload], { type: "application/json;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `efnet-log-2mb-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);

  // Flush memory and DOM window clean
  memoryState.logs = [];
  msgWindow.replaceChildren();
}

function syncMemorySize() {
  const raw = JSON.stringify(memoryState);
  const bytes = new TextEncoder().encode(raw).length;

  if (bytes >= MAX_LOG_BYTES) {
    flushAndDownloadArchive();
    const cleanRaw = JSON.stringify(memoryState);
    seedEl.textContent = cleanRaw;
    memBadge.textContent = "MEM: 0.00 KB (FLUSHED)";
    renderLogEntry({
      time: formatTime(new Date()),
      nick: "",
      text: "2 MB ceiling reached — archived log file and flushed memory clean.",
      sys: true
    }, true);
    return;
  }

  seedEl.textContent = raw;
  const kb = (bytes / 1024).toFixed(2);
  memBadge.textContent = `MEM: ${kb} / 2048 KB`;
}

function renderLogEntry(entry, record = true) {
  const row = document.createElement("div");
  row.className = "msg-line";

  const timeSpan = document.createElement("span");
  timeSpan.className = "msg-time";
  timeSpan.textContent = `[${entry.time}]`;
  row.appendChild(timeSpan);

  if (entry.sys) {
    const sysSpan = document.createElement("span");
    sysSpan.className = "msg-system";
    sysSpan.textContent = `* ${entry.text}`;
    row.appendChild(sysSpan);
  } else {
    const nickSpan = document.createElement("span");
    nickSpan.className = entry.nick === currentNick ? "msg-nick self" : "msg-nick";
    nickSpan.textContent = `<${entry.nick}>`;

    const textSpan = document.createElement("span");
    textSpan.className = "msg-text";
    textSpan.textContent = entry.text;

    row.append(nickSpan, textSpan);
  }

  msgWindow.appendChild(row);
  msgWindow.scrollTop = msgWindow.scrollHeight;

  if (record) {
    memoryState.logs.push(entry);
    syncMemorySize();
  }
}
renderUsers();
appendMessage("", Connected to ${currentChannel}. Type /help for all commands or /connect <wss://gateway> to go live., true);
})
updateMemoryMeter();
