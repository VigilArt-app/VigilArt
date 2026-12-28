type Device = Pick<Navigator, "userAgent" | "maxTouchPoints">;

// iPadOS presents itself as a Mac: only the touch screen tells them apart.
export const isIosDevice = ({ userAgent, maxTouchPoints }: Device): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) ||
  (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
