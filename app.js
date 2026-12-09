const ringSlots = new Array(16).fill("");
let ringIdx = 0;

const ringInput = document.getElementById("ringInput");

function syncRingUI() {
  ringInput.value = ringSlots[ringIdx];
  ringInput.placeholder = `Stage message in ring slot ${ringIdx}...`;
}

ringInput.addEventListener("input", (e) => {
  ringSlots[ringIdx] = e.target.value;
});

document.getElementById("spinPrevBtn").addEventListener("click", () => {
  ringIdx = (ringIdx - 1 + 16) % 16;
  syncRingUI();
});

document.getElementById("spinNextBtn").addEventListener("click", () => {
  ringIdx = (ringIdx + 1) % 16;
  syncRingUI();
});

document.getElementById("copyRingBtn").addEventListener("click", async () => {
  const text = ringSlots[ringIdx].trim();
  if (!text) return;
  await navigator.clipboard.writeText(text);
});
