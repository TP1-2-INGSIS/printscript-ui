/**
 * cy.intercept cannot stub WebSockets, so the specs replace window.WebSocket before the app
 * loads (cy.visit onBeforeLoad) with a small fake that replays the backend protocol frames.
 */
export type WsFrame = Record<string, unknown>;

export type FakeSocket = {
  url: string;
  /** Sends one server frame to the app (JSON encoded, like the real backend). */
  emit: (frame: WsFrame) => void;
  /** Sends the frames in order, `gapMs` apart. */
  play: (frames: WsFrame[], gapMs?: number) => void;
  /** Closes the socket from the server side. */
  close: () => void;
  /** Registers the callback for frames sent by the client (`input`, `stop`). */
  onClientMessage: (fn: (message: WsFrame) => void) => void;
};

export type WsHandler = (socket: FakeSocket) => void;

export type FakeWsRecord = { urls: string[]; sent: WsFrame[] };

declare global {
  interface Window {
    __fakeWs?: FakeWsRecord;
  }
}

export const installFakeWebSocket = (win: Window, handler: WsHandler): FakeWsRecord => {
  const record: FakeWsRecord = { urls: [], sent: [] };
  win.__fakeWs = record;

  class FakeWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;

    readyState = FakeWebSocket.CONNECTING;
    onopen: ((event: unknown) => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onerror: ((event: unknown) => void) | null = null;
    onclose: ((event: unknown) => void) | null = null;
    private clientListener: ((message: WsFrame) => void) | null = null;

    constructor(readonly url: string) {
      record.urls.push(url);
      // Let the app attach its handlers (it does so synchronously after the constructor).
      win.setTimeout(() => {
        this.readyState = FakeWebSocket.OPEN;
        this.onopen?.({ type: 'open' });
        handler({
          url,
          emit: (frame) => this.emit(frame),
          play: (frames, gapMs = 30) =>
            frames.forEach((frame, i) => win.setTimeout(() => this.emit(frame), gapMs * (i + 1))),
          close: () => this.close(),
          onClientMessage: (fn) => {
            this.clientListener = fn;
          },
        });
      }, 10);
    }

    private emit(frame: WsFrame) {
      if (this.readyState !== FakeWebSocket.OPEN) return;
      this.onmessage?.({ data: JSON.stringify(frame) });
    }

    send(data: string) {
      const message = JSON.parse(data) as WsFrame;
      record.sent.push(message);
      this.clientListener?.(message);
    }

    close() {
      if (this.readyState === FakeWebSocket.CLOSED) return;
      this.readyState = FakeWebSocket.CLOSED;
      win.setTimeout(() => this.onclose?.({ type: 'close' }), 0);
    }
  }

  (win as unknown as { WebSocket: unknown }).WebSocket = FakeWebSocket;
  return record;
};
