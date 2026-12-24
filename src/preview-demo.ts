// Generated in the note's own document. No network request, source file or serialised image.
export function demoCard(doc: Document): HTMLCanvasElement {
  const card = doc.createElement("canvas");
  card.width = 880;
  card.height = 420;
  card.className = "div-preview-image";
  card.setAttribute("role", "img");
  card.setAttribute("aria-label", "Offline demo of a morning activity log");
  const ctx = card.getContext("2d");
  if (!ctx) throw new Error();
  ctx.fillStyle = "#f9f4e9";
  ctx.fillRect(0, 0, 880, 420);
  ctx.fillStyle = "#134f4c";
  ctx.fillRect(0, 0, 308, 420);
  ctx.fillStyle = "#fccc80";
  ctx.beginPath();
  ctx.arc(193, 262, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#619587";
  ctx.beginPath();
  ctx.moveTo(0, 233);
  ctx.bezierCurveTo(124, 239, 160, 361, 308, 276);
  ctx.lineTo(308, 420);
  ctx.lineTo(0, 420);
  ctx.fill();
  ctx.fillStyle = "#33776e";
  ctx.beginPath();
  ctx.moveTo(0, 360);
  ctx.bezierCurveTo(117, 361, 187, 266, 308, 320);
  ctx.lineTo(308, 420);
  ctx.lineTo(0, 420);
  ctx.fill();
  ctx.fillStyle = "#ffedc1";
  ctx.font = "600 21px system-ui";
  ctx.fillText("OFFLINE DEMO", 36, 57, 236);
  ctx.fillStyle = "#fff9e8";
  ctx.font = "bold 52px system-ui";
  ctx.fillText("Activity", 34, 126, 240);
  ctx.fillText("Receipt", 34, 181, 240);
  ctx.fillStyle = "#27645d";
  ctx.font = "600 32px system-ui";
  ctx.fillText("My morning", 356, 71, 440);
  const records = [
    ["09:00", "Organized ideas"],
    ["09:30", "Finished a draft"],
    ["10:00", "Walked to a café"],
  ] as const;
  records.forEach(([time, task], index) => {
    const y = 154 + index * 86;
    ctx.fillStyle = "#c7cebd";
    ctx.fillRect(356, y + 26, 469, 2);
    ctx.fillStyle = "#9c5431";
    ctx.font = "26px ui-monospace, monospace";
    ctx.fillText(time, 356, y, 103);
    ctx.fillStyle = "#21453d";
    ctx.font = "italic 32px Georgia, serif";
    ctx.fillText(task, 486, y, 338);
  });
  return card;
}
