const SIZE = { width: 340, height: 560 };
let popup: Window | null = null;

/**
 * Opens or closes the mini view. Preferred: a floating always-on-top window (Document Picture-in-Picture,
 * Edge/Chrome) holding the /mini page. Fallback: a small ordinary popup window.
 */
export async function toggleMini(): Promise<"opened" | "closed" | "blocked"> {
  const dpip = (window as any).documentPictureInPicture;
  if (dpip?.window) {
    dpip.window.close();
    return "closed";
  }
  if (popup && !popup.closed) {
    popup.close();
    popup = null;
    return "closed";
  }
  if (dpip) {
    try {
      const win = await dpip.requestWindow(SIZE);
      const frame = win.document.createElement("iframe");
      frame.setAttribute("src", `${location.origin}/mini`);
      frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0";
      win.document.body.style.margin = "0";
      win.document.body.append(frame);
      return "opened";
    } catch {
      // refused (e.g. no user gesture): use the plain popup below
    }
  }
  const left = Math.max(0, screen.availWidth - SIZE.width - 8);
  popup = window.open("/mini", "habits-mini", `popup=yes,width=${SIZE.width},height=${SIZE.height},left=${left},top=80`);
  return popup ? "opened" : "blocked";
}
