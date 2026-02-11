// server.js
const { Server } = require("socket.io");
const express = require("express");
const http = require("http");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcrypt");
require("dotenv").config();

const User = require("./models/User");
const GroupMessage = require("./models/GroupMessage"); 

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// serve your HTML pages from /view
app.use(express.static("view"));
app.use("/public", express.static("public"));

// connect to MongoDB (local)
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log(" MongoDB Connected"))
  .catch((err) => console.log(" MongoDB Connection Error:", err.message));

// Home route (opens login page)
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/view/login.html");
});

// Health check route
app.get("/health", (req, res) => {
  res.json({ ok: true, message: "Server is working" });
});

// -------------------- AUTH APIs --------------------

// Signup
app.post("/api/signup", async (req, res) => {
  try {
    const { username, firstname, lastname, password } = req.body;

    if (!username || !firstname || !lastname || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existing = await User.findOne({ username });
    if (existing) {
      return res.status(400).json({ message: "Username already exists" });
    }

    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      username,
      firstname,
      lastname,
      password: hashed
    });

    return res.json({
      message: "Signup success",
      user: { username: user.username, firstname: user.firstname, lastname: user.lastname }
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// Login
app.post("/api/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required" });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(400).json({ message: "Invalid username or password" });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(400).json({ message: "Invalid username or password" });
    }

    return res.json({
      message: "Login success",
      user: { username: user.username, firstname: user.firstname, lastname: user.lastname }
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// -------------------- SOCKET.IO --------------------

io.on("connection", (socket) => {
  console.log(" User connected:", socket.id);

  socket.on("privateMessage", async (data) => {
  // data: { to, message, from }

  io.to(data.to).emit("receivePrivateMessage", data);
  io.to(socket.id).emit("receivePrivateMessage", data);
});

socket.on("typing", (data) => {
  // data: { to, from }
  io.to(data.to).emit("showTyping", data.from);
});

  // Join room + send history
  socket.on("joinRoom", async (room) => {
    try {
      socket.join(room);
      socket.data.room = room;

      console.log(` ${socket.id} joined room: ${room}`);
      socket.emit("system", `Joined room: ${room}`);

      //  Load last 20 messages from MongoDB for this room
      const oldMessages = await GroupMessage.find({ room })
        .sort({ date_sent: 1 })
        .limit(20);

      socket.emit("roomHistory", oldMessages);
    } catch (err) {
      console.log("joinRoom error:", err.message);
      socket.emit("system", "Error loading room history");
    }
  });

  // Send message + save to MongoDB
  socket.on("sendMessage", async (data) => {
    try {
      // data: { room, message, from }
      console.log(" message:", data);

      //  Save message to MongoDB
      await GroupMessage.create({
        from_user: data.from,
        room: data.room,
        message: data.message
      });

      //  Send to everyone in room
      io.to(data.room).emit("receiveMessage", data);
    } catch (err) {
      console.log(" sendMessage error:", err.message);
      socket.emit("system", "Error saving message");
    }
  });

  socket.on("disconnect", () => {
    console.log(" User disconnected:", socket.id);
  });
});

// ---------------------------------------------------

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(` Server running: http://localhost:${PORT}`);
});