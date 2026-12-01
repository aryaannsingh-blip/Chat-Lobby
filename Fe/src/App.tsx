import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import "./App.css";

type ChatMessage = {
  id: string;
  sender: string;
  text: string;
  sentAt: string;
};

type ChatPayload = {
  version: 1;
  id: string;
  sender: string;
  text: string;
  sentAt: string;
};

const WS_URL = import.meta.env.VITE_WS_URL;

function getWebSocketUrl() {
  if (WS_URL) return WS_URL;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.hostname}:8080`;
}

function App() {
  const [roomInput, setRoomInput] = useState("");
  const [nameInput, setNameInput] = useState(() => localStorage.getItem("lobby-name") ?? "");
  const [roomId, setRoomId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [connection, setConnection] = useState<"connecting" | "connected" | "disconnected">("disconnected");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!roomId || !displayName) return;

    setConnection("connecting");
    setError("");
    const socket = new WebSocket(getWebSocketUrl());
    socketRef.current = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: "join", payload: { roomId } }));
      setConnection("connected");
    };

    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as Partial<ChatPayload>;
        if (payload.version === 1 && typeof payload.text === "string") {
          setMessages((current) => [...current, {
            id: payload.id ?? `${Date.now()}-${Math.random()}`,
            sender: payload.sender ?? "Guest",
            text: payload.text,
            sentAt: payload.sentAt ?? new Date().toISOString(),
          }]);
          return;
        }
      } catch {
        // Older clients send plain text; keep those messages readable too.
      }
      setMessages((current) => [...current, {
        id: `${Date.now()}-${Math.random()}`,
        sender: "Guest",
        text: event.data,
        sentAt: new Date().toISOString(),
      }]);
    };

    socket.onerror = () => {
      if (socketRef.current !== socket) return;
      setError("Couldn’t reach the chat server. Check that the backend is running.");
    };

    socket.onclose = () => {
      if (socketRef.current === socket) setConnection("disconnected");
    };

    return () => {
      socket.close();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [roomId, displayName]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (roomId && connection === "connected") inputRef.current?.focus();
  }, [roomId, connection]);

  const joinRoom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextRoom = roomInput.trim();
    const nextName = nameInput.trim();
    if (!nextRoom || !nextName) return;
    setMessages([]);
    setDisplayName(nextName);
    setRoomId(nextRoom);
    localStorage.setItem("lobby-name", nextName);
  };

  const sendMessage = () => {
    const text = draft.trim();
    const socket = socketRef.current;
    if (!text || !socket || socket.readyState !== WebSocket.OPEN) return;

    const message: ChatPayload = {
      version: 1,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: displayName,
      text,
      sentAt: new Date().toISOString(),
    };
    socket.send(JSON.stringify({ type: "chat", payload: { message: JSON.stringify(message) } }));
    setDraft("");
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const leaveRoom = () => {
    socketRef.current?.close();
    setRoomId("");
    setDisplayName("");
    setMessages([]);
    setDraft("");
    setConnection("disconnected");
    setError("");
  };

  const copyRoom = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Couldn’t copy the room ID. You can select and copy it instead.");
    }
  };

  if (!roomId) {
    return (
      <main className="join-page">
        <header className="topbar">
          <a className="brand" href="#home" aria-label="Lobby home">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>lobby</span>
          </a>
          <span className="topbar-note">A little space to talk</span>
        </header>

        <section className="join-layout" aria-labelledby="welcome-title">
          <div className="join-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> YOUR PEOPLE, YOUR ROOM</p>
            <h1 id="welcome-title">Good conversations<br />start <span>somewhere.</span></h1>
            <p className="join-description">Pick a room ID and invite anyone in. No account, no fuss — just a place for your group to talk.</p>
            <div className="note-card">
              <span className="note-icon" aria-hidden="true">↗</span>
              <p><strong>Already have a room?</strong><br />Use the same room ID as your friends to join their conversation.</p>
            </div>
          </div>

          <form className="join-card" onSubmit={joinRoom}>
            <div className="card-heading">
              <span className="card-number">01</span>
              <div><h2>Step into a room</h2><p>It takes about two seconds.</p></div>
            </div>

            <label className="field-label" htmlFor="display-name">Your name</label>
            <input
              id="display-name"
              className="text-field"
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              placeholder="What should we call you?"
              maxLength={32}
              autoComplete="nickname"
              required
            />

            <label className="field-label room-label" htmlFor="room-id">Room ID</label>
            <input
              id="room-id"
              className="text-field"
              value={roomInput}
              onChange={(event) => setRoomInput(event.target.value)}
              placeholder="e.g. friday-night"
              maxLength={48}
              autoComplete="off"
              required
            />
            <p className="field-hint">Share this ID with others so they can join.</p>

            <button className="join-button" type="submit">
              Join conversation <span aria-hidden="true">↗</span>
            </button>
            <p className="privacy-note"><span aria-hidden="true">⌁</span> Your room is only visible to people with its ID.</p>
          </form>
        </section>
        <footer className="page-footer"><span>LOBBY, OPEN TO EVERYONE</span><span>MAKE YOURSELF AT HOME</span></footer>
      </main>
    );
  }

  return (
    <main className="chat-page">
      <header className="chat-topbar">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); leaveRoom(); }} aria-label="Leave room and return home">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>lobby</span>
        </a>
        <div className="you-pill"><span className="avatar avatar-you">{displayName.slice(0, 1).toUpperCase()}</span><span>{displayName}</span></div>
      </header>

      <section className="chat-shell" aria-label={`Room ${roomId}`}>
        <aside className="room-sidebar">
          <div className="sidebar-label">YOUR SPACE</div>
          <div className="room-card active-room">
            <span className="room-symbol" aria-hidden="true">#</span>
            <div className="room-card-copy"><strong>{roomId}</strong><span>Room conversation</span></div>
            <span className="active-indicator" aria-label="Current room" />
          </div>
          <div className="sidebar-bottom">
            <div className="sidebar-label">ROOM NOTE</div>
            <p className="sidebar-note">Anyone with this room ID can join the conversation.</p>
            <div className="sidebar-divider" />
            <button className="leave-button" type="button" onClick={leaveRoom}><span aria-hidden="true">↩</span> Leave room</button>
          </div>
        </aside>

        <div className="conversation">
          <header className="conversation-header">
            <div className="conversation-title"><span className="room-hash">#</span><div><h1>{roomId}</h1><p>A room for your people</p></div></div>
            <div className="conversation-actions">
              <button type="button" className="share-button" onClick={copyRoom} aria-label="Copy room ID">
                <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="10" rx="2" /><path d="M12 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>
                {copied ? "Copied" : "Invite"}
              </button>
              <span className={`connection-state ${connection}`}><i />{connection === "connected" ? "Connected" : connection === "connecting" ? "Connecting" : "Offline"}</span>
            </div>
          </header>

          <div className="message-list" aria-live="polite">
            <div className="conversation-intro"><span className="intro-mark">#</span><h2>Welcome to {roomId}</h2><p>This is the beginning of your conversation.<br />Say hello and make yourself at home.</p></div>
            {messages.length > 0 && <div className="day-divider"><span />TODAY<span /></div>}
            {messages.map((message, index) => {
              const own = message.sender === displayName;
              const previous = messages[index - 1];
              const grouped = previous?.sender === message.sender && new Date(message.sentAt).getTime() - new Date(previous.sentAt).getTime() < 5 * 60 * 1000;
              return (
                <article className={`message-row${own ? " own-message" : ""}${grouped ? " grouped-message" : ""}`} key={message.id}>
                  {!grouped && <span className={`avatar message-avatar ${own ? "avatar-you" : "avatar-guest"}`}>{message.sender.slice(0, 1).toUpperCase()}</span>}
                  {grouped && <span className="message-gutter" />}
                  <div className="message-body">
                    {!grouped && <div className="message-meta"><strong>{own ? "You" : message.sender}</strong><time dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time></div>}
                    <p>{message.text}</p>
                  </div>
                </article>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <div className="composer-wrap">
            {error && <p className="error-banner" role="status">{error}</p>}
            {connection !== "connected" && <p className="composer-status">{connection === "connecting" ? "Connecting to the room…" : "Reconnecting may be needed. Check the chat server."}</p>}
            <div className="composer">
              <input
                ref={inputRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onComposerKeyDown}
                placeholder={connection === "connected" ? `Message #${roomId}` : "Waiting for the room to connect…"}
                maxLength={2000}
                disabled={connection !== "connected"}
                aria-label="Message"
              />
              <span className="composer-hint">↵ to send</span>
              <button className="send-button" type="button" disabled={!draft.trim() || connection !== "connected"} onClick={sendMessage} aria-label="Send message">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10 17 3l-4.2 14-2.3-5.1L3 10Z" /><path d="m10.5 11.9 3.4-4" /></svg>
              </button>
            </div>
            <p className="composer-caption">Keep it kind. Keep it human.</p>
          </div>
        </div>
      </section>
      <footer className="chat-footer"><span>Messages are shared live</span><span>ROOM ID <b>{roomId}</b></span></footer>
    </main>
  );
}

export default App;
