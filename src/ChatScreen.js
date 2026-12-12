import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  AppState, // <-- Added AppState
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage"; // <-- Added AsyncStorage
import {
  loadCachedMessages,
  saveCachedMessages,
  mergeMessages,
} from "../utils/messageCache";

import { API_BASE_URL, WS_BASE_URL } from "./config";

const TOKEN_TTL_MS = 50 * 60 * 1000; // Reuse ws_token for 4 minutes (adjust to your Django token expiry)

export default function ChatScreen({ session, roomName, title, onBack }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("Connecting...");
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUser, setTypingUser] = useState("");
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  const wsRef = useRef(null);
  const flatListRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  // Extract recipient username when title is "@username" in a DM
  const dmRecipient =
    roomName.startsWith("dm_") && title.startsWith("@")
      ? title.slice(1)
      : null;

  useEffect(() => {
    let active = true;
    const tokenCacheKey = `ws_token_${session.auth_token}_${roomName}`;
    const userKey = session.user_id ?? session.username;

    async function hydrateAndConnect(isWakeUp = false) {
      // 1. Load cached messages immediately on initial mount so the room opens with zero wait
      if (!isWakeUp) {
        const cached = await loadCachedMessages(roomName, userKey);
        if (active && cached.length > 0) {
          setMessages(cached);
          setIsInitialLoading(false);
          setIsSyncing(true);
        }
      } else {
        setIsSyncing(true);
      }

      // Close any frozen/zombie socket from sleep before opening a new one
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close();
        wsRef.current = null;
      }

      try {
        setStatus("Authenticating...");
        let wsToken = null;

        // 2. Check AsyncStorage for a recent valid ws_token first (avoids HTTP round-trip on wake-up)
        const cachedTokenRaw = await AsyncStorage.getItem(tokenCacheKey);
        if (cachedTokenRaw) {
          const parsed = JSON.parse(cachedTokenRaw);
          if (parsed?.token && Date.now() - parsed.savedAt < TOKEN_TTL_MS) {
            wsToken = parsed.token;
          }
        }

        // 3. Only request a new token if none is cached or it expired
        if (!wsToken) {
          const res = await fetch(`${API_BASE_URL}/api/ws-token/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              auth_token: session.auth_token,
              room_name: roomName,
            }),
          });
          const data = await res.json();

          if (!res.ok || !data.ws_token) {
            if (active) {
              setStatus(data.error || "Token error");
              setIsInitialLoading(false);
              setIsSyncing(false);
            }
            return;
          }

          wsToken = data.ws_token;
          await AsyncStorage.setItem(
            tokenCacheKey,
            JSON.stringify({ token: wsToken, savedAt: Date.now() })
          );
        }

        if (!active) return;

        // 4. Open WebSocket immediately
        const wsUrl = `${WS_BASE_URL}/ws/chat/${roomName}/?token=${encodeURIComponent(
          wsToken
        )}`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (active) setStatus("Connected");
        };

        ws.onmessage = (event) => {
          if (!active) return;
          try {
            const payload = JSON.parse(event.data);

            if (payload.type === "history" && Array.isArray(payload.messages)) {
              const formattedHistory = payload.messages.map((m, idx) => ({
                id: `hist-${idx}-${m.timestamp || idx}`,
                type: "chat",
                username: m.username,
                message: m.message,
                timestamp: m.timestamp,
              }));
              setMessages(formattedHistory);
              saveCachedMessages(roomName, formattedHistory, userKey);
              setIsInitialLoading(false);
              setIsSyncing(false);
            } else if (
              payload.type === "chat_message" ||
              (payload.message && payload.username)
            ) {
              setMessages((prev) => {
                const updated = [
                  ...prev,
                  {
                    id: `msg-${Date.now()}-${Math.random()}`,
                    type: "chat",
                    username: payload.username,
                    message: payload.message,
                    timestamp: payload.timestamp,
                  },
                ];
                saveCachedMessages(roomName, updated, userKey);
                return updated;
              });
            } else if (payload.type === "system_message") {
              setMessages((prev) => [
                ...prev,
                {
                  id: `sys-${Date.now()}-${Math.random()}`,
                  type: "system",
                  message: payload.message,
                },
              ]);
            } else if (
              payload.type === "user_list" &&
              Array.isArray(payload.users)
            ) {
              setOnlineUsers(payload.users);
            } else if (
              payload.type === "user_typing" ||
              payload.is_typing !== undefined
            ) {
              if (payload.username && payload.username !== session.username) {
                setTypingUser(payload.is_typing ? payload.username : "");
              }
            }
          } catch (err) {
            console.log("WS parse error:", err);
          }
        };

        ws.onerror = () => {
          if (active) {
            setStatus("Connection error");
            setIsInitialLoading(false);
            setIsSyncing(false);
          }
        };

        ws.onclose = async (e) => {
          if (!active) return;
          // If server rejected a cached token as expired/invalid, clear cache and retry once
          if (e.code === 4001 || e.code === 4003) {
            await AsyncStorage.removeItem(tokenCacheKey);
            hydrateAndConnect(true);
            return;
          }
          setStatus(`Disconnected (${e.code})`);
          setIsInitialLoading(false);
          setIsSyncing(false);
        };
      } catch (err) {
        if (active) {
          setStatus("Network error");
          setIsInitialLoading(false);
          setIsSyncing(false);
        }
      }
    }

    hydrateAndConnect(false);

    // 5. Reconnect immediately when phone wakes up from sleep/background
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextAppState === "active" &&
        active
      ) {
        hydrateAndConnect(true);
      }
      appStateRef.current = nextAppState;
    });

    return () => {
      active = false;
      subscription.remove();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomName]);


  const sendTyping = (isTyping) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (isTypingRef.current === isTyping) return;
    isTypingRef.current = isTyping;
    wsRef.current.send(
      JSON.stringify({ type: "typing", is_typing: isTyping })
    );
  };

  const handleTextChange = (text) => {
    setInput(text);
    sendTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendTyping(false);
    }, 1500);
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }

    const payload = {
      type: "chat",
      message: trimmed,
    };
    if (dmRecipient) {
      payload.recipient = dmRecipient;
    }

    wsRef.current.send(JSON.stringify(payload));
    setInput("");
    sendTyping(false);
  };

  const formatTime = (iso) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const renderItem = ({ item }) => {
    if (item.type === "system") {
      return <Text style={styles.systemText}>{item.message}</Text>;
    }

    const isMe = item.username === session.username;
    return (
      <View
        style={[
          styles.bubbleWrapper,
          isMe ? styles.bubbleRight : styles.bubbleLeft,
        ]}
      >
        {!isMe && <Text style={styles.senderName}>{item.username}</Text>}
        <View style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}>
          <Text style={styles.messageText}>{item.message}</Text>
          {item.timestamp ? (
            <Text style={styles.timeText}>{formatTime(item.timestamp)}</Text>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.titleBlock}>
          <Text style={styles.roomTitle}>{title}</Text>
          <Text style={styles.statusText}>
            {status}
            {onlineUsers.length > 0 ? ` • ${onlineUsers.length} online` : ""}
          </Text>
        </View>
      </View>

      {/* Message Feed */}
      {(status === "Connecting..." || status === "Authenticating...") && messages.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#3b82f6" />
          <Text style={styles.statusText}>{status}</Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
        />
      )}

      {/* Typing Indicator */}
      {typingUser ? (
        <Text style={styles.typingIndicator}>{typingUser} is typing...</Text>
      ) : null}

      {/* Input Row */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Type a message..."
          placeholderTextColor="#888"
          value={input}
          onChangeText={handleTextChange}
          onSubmitEditing={handleSend}
          returnKeyType="send"
        />
        <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f172a" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1e293b",
    paddingTop: 46,
    paddingBottom: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#334155",
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: "#334155",
    borderRadius: 6,
    marginRight: 12,
  },
  backText: { color: "#f8fafc", fontWeight: "600" },
  titleBlock: { flex: 1 },
  roomTitle: { color: "#f8fafc", fontSize: 18, fontWeight: "bold" },
  statusText: { color: "#94a3b8", fontSize: 12, marginTop: 2 },
  centerBox: { flex: 1, justifyContent: "center", alignItems: "center" },
  listContent: { padding: 14, paddingBottom: 20 },
  systemText: {
    color: "#64748b",
    fontSize: 12,
    textAlign: "center",
    marginVertical: 6,
    fontStyle: "italic",
  },
  bubbleWrapper: { marginBottom: 10, maxWidth: "80%" },
  bubbleLeft: { alignSelf: "flex-start" },
  bubbleRight: { alignSelf: "flex-end" },
  senderName: { color: "#94a3b8", fontSize: 12, marginBottom: 2, marginLeft: 4 },
  bubble: { padding: 10, borderRadius: 12 },
  myBubble: { backgroundColor: "#2563eb", borderBottomRightRadius: 2 },
  otherBubble: { backgroundColor: "#1e293b", borderBottomLeftRadius: 2 },
  messageText: { color: "#f8fafc", fontSize: 15 },
  timeText: {
    color: "#cbd5e1",
    fontSize: 10,
    alignSelf: "flex-end",
    marginTop: 4,
  },
  typingIndicator: {
    color: "#60a5fa",
    fontSize: 12,
    paddingHorizontal: 16,
    paddingBottom: 4,
    fontStyle: "italic",
  },
  inputRow: {
    flexDirection: "row",
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: Platform.OS === "android" ? 48 : 24,
    backgroundColor: "#1e293b",
    borderTopWidth: 1,
    borderTopColor: "#334155",
  },

  input: {
    flex: 1,
    backgroundColor: "#0f172a",
    color: "#f8fafc",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 8,
    fontSize: 15,
  },
  sendBtn: {
    backgroundColor: "#3b82f6",
    borderRadius: 20,
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  sendText: { color: "#fff", fontWeight: "bold" },
});

