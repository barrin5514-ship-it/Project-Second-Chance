import type { Request, Response } from 'express';

/**
 * A content-length pre-check runs before the JSON parser. Answering while the
 * client is still writing can reset the connection before it reads the 413, so
 * drain the rejected body first. A bounded timer prevents a client that lies
 * about its length from holding the connection open indefinitely.
 */
export function sendTooLarge(req: Request, res: Response): void {
  let finished = false;
  const finish = (): void => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (!res.headersSent) res.status(413).json({ error: 'request-too-large' });
  };
  const timer = setTimeout(() => {
    finish();
    req.destroy();
  }, 1_000);
  timer.unref();
  req.once('end', finish);
  req.once('error', finish);
  req.once('aborted', finish);
  req.resume();
}
