const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const {
  getOrCreateRoomState,
  addPlayerToRoom,
  applyAttack,
  applyShopAction,
  rollDice,
  endTurn,
  useConsumable,
} = require("./state");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const CLIENT_DIR = path.join(__dirname, "..", "client");
app.use(express.static(CLIENT_DIR));

io.on("connection", (socket) => {
  socket.on("joinRoom", ({ roomCode }) => {
    const code = (roomCode || "lobby").trim() || "lobby";

    if (socket.data.roomCode) socket.leave(socket.data.roomCode);
    socket.data.roomCode = code;
    socket.join(code);

    const room = getOrCreateRoomState(code);
    const res = addPlayerToRoom(room, socket.id);
    if (res?.toast) socket.emit("toast", res.toast);

    // ✅ 클라에서 "내 플레이어" 식별용
    socket.emit("you", { id: socket.id });

    io.to(code).emit("state", room.publicState());
  });

  socket.on("attack", ({ roomCode, slotIndex }) => {
    const code = (roomCode || socket.data.roomCode || "lobby").trim() || "lobby";
    const room = getOrCreateRoomState(code);

    const res = applyAttack(room, socket.id, Number(slotIndex));
    if (res?.toast) socket.emit("toast", res.toast);

    io.to(code).emit("state", room.publicState());
  });

  socket.on("shopAction", ({ roomCode, action, id, optionIndex }) => {
    const code = (roomCode || socket.data.roomCode || "lobby").trim() || "lobby";
    const room = getOrCreateRoomState(code);

    const res = applyShopAction(room, socket.id, action, id, optionIndex);
    if (res?.toast) socket.emit("toast", res.toast);

    io.to(code).emit("state", room.publicState());
  });

  socket.on("useConsumable", ({ roomCode, id }) => {
    const code = (roomCode || socket.data.roomCode || "lobby").trim() || "lobby";
    const room = getOrCreateRoomState(code);

    const res = useConsumable(room, socket.id, id);
    if (res?.toast) socket.emit("toast", res.toast);

    io.to(code).emit("state", room.publicState());
  });

  socket.on("rollDice", ({ roomCode }) => {
    const code = (roomCode || socket.data.roomCode || "lobby").trim() || "lobby";
    const room = getOrCreateRoomState(code);

    const res = rollDice(room, socket.id);
    if (res?.dice != null) socket.emit("diceResult", res.dice);
    if (res?.toast) socket.emit("toast", res.toast);

    io.to(code).emit("state", room.publicState());
  });

  socket.on("endTurn", ({ roomCode }) => {
    const code = (roomCode || socket.data.roomCode || "lobby").trim() || "lobby";
    const room = getOrCreateRoomState(code);

    const res = endTurn(room, socket.id);
    if (res?.toast) socket.emit("toast", res.toast);

    io.to(code).emit("state", room.publicState());
  });

  socket.on("disconnect", () => {});
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Listening on ${PORT}`));