# Lobby

A small, room based chat frontend. Everyone who joins with the same room ID shares messages in real time.

## Run locally

Start the WebSocket backend from the project root in one terminal:

```sh
npm run dev
```

Then start the frontend from `Fe` in another terminal:

```sh
npm run dev
```

The frontend connects to `ws://<current-host>:8080` by default. Set `VITE_WS_URL` in a local `.env` file if the backend is hosted somewhere else, for example:

```env
VITE_WS_URL=ws://localhost:8080
```
