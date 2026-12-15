import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import AuthScreen from "./src/AuthScreen";
import LobbyScreen from "./src/LobbyScreen";
import ChatScreen from "./src/ChatScreen";
import { API_BASE_URL, WS_BASE_URL } from "./src/config";
import { clearUserCacheOnLogout } from "./utils/messageCache";

const STORAGE_KEY = "wschat_session_v1";
const getUnreadKey = (user) =>
  user ? `wschat_unread_${user.user_id ?? user.username}` : null;

export default function App() {
  const [session, setSession] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null); // { roomName, title }
  const [unreadMap, setUnreadMap] = useState({}); // { [senderUsername]: count }
  const [booting, setBooting] = useState(true);

  const activeRoomRef = useRef(null);
  activeRoomRef.current = activeRoom;

  useEffect(() => {
    async function loadSession() {
      try {
        let rawSession = await SecureStore.getItemAsync(STORAGE_KEY);

        // One-time migration from unencrypted AsyncStorage to SecureStore
        if (!rawSession) {
          const legacySession = await AsyncStorage.getItem(STORAGE_KEY);
          if (legacySession) {
            await SecureStore.setItemAsync(STORAGE_KEY, legacySession);
            await AsyncStorage.removeItem(STORAGE_KEY);
            rawSession = legacySession;
          }
        }

        if (rawSession) {
          setSession(JSON.parse(rawSession));
        }
      } catch {
        // Fallback if SecureStore is unavailable on a specific device
        const fallback = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
        if (fallback) setSession(JSON.parse(fallback));
      } finally {
        setBooting(false);
      }
    }

    loadSession();
  }, []);

  // Load the active user's unreadMap whenever session changes
  useEffect(() => {
    const key = getUnreadKey(session);
    if (!key) {
      setUnreadMap({});
      return;
    }
    AsyncStorage.getItem(key)
      .then((raw) => setUnreadMap(raw ? JSON.parse(raw) : {}))
      .catch(() => setUnreadMap({}));
  }, [session]);

  // Persist unreadMap to the active user's key whenever it changes
  useEffect(() => {
    const key = getUnreadKey(session);
    if (!booting && key) {
      AsyncStorage.setItem(key, JSON.stringify(unreadMap)).catch(() => {});
    }
  }, [unreadMap, booting, session]);

  const handleAuthSuccess = async (data) => {
    setSession(data);
    try {
      await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(data));
    } catch {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  };

  const handleLogout = async () => {
    setActiveRoom(null);
    setSession(null);
    setUnreadMap({});
    await SecureStore.deleteItemAsync(STORAGE_KEY).catch(() => {});
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    await clearUserCacheOnLogout();
  };

  // Background personal listener for live unread_dm events
  useEffect(() => {
    if (!session) return;
    let active = true;
    let notifyWs = null;
    let reconnectTimer = null;

    const notifyRoom = `notify_${session.username}`;

    async function connectNotifySocket() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/ws-token/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            auth_token: session.auth_token,
            room_name: notifyRoom,
          }),
        });

        // Auto-logout if the server explicitly rejects an expired/invalid token
        if (res.status === 401 || res.status === 403) {
          if (active) handleLogout();
          return;
        }

        const data = await res.json();
        if (!res.ok || !data.ws_token || !active) return;

        const url = `${WS_BASE_URL}/ws/chat/${notifyRoom}/?token=${encodeURIComponent(
          data.ws_token
        )}`;
        notifyWs = new WebSocket(url);

        notifyWs.onmessage = (event) => {
          if (!active) return;
          try {
            const payload = JSON.parse(event.data);
            if (payload.type === "unread_dm" && payload.sender) {
              // Ignore if user is currently viewing that exact DM room
              if (activeRoomRef.current?.roomName === payload.room_name) {
                return;
              }
              setUnreadMap((prev) => ({
                ...prev,
                [payload.sender]: (prev[payload.sender] || 0) + 1,
              }));
            }
          } catch {}
        };

        notifyWs.onclose = () => {
          if (active) {
            reconnectTimer = setTimeout(connectNotifySocket, 4000);
          }
        };
      } catch {
        if (active) {
          reconnectTimer = setTimeout(connectNotifySocket, 5000);
        }
      }
    }

    connectNotifySocket();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (notifyWs) notifyWs.close();
    };
  }, [session]);

  const handleOpenRoom = (roomName, title) => {
    // Clear badge if opening a DM (@username)
    if (title.startsWith("@")) {
      const sender = title.slice(1);
      setUnreadMap((prev) => {
        if (!prev[sender]) return prev;
        const next = { ...prev };
        delete next[sender];
        return next;
      });
    }
    setActiveRoom({ roomName, title });
  };

  if (booting) {
    return (
      <View style={{ flex: 1, backgroundColor: "#0f172a", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (!session) {
    return <AuthScreen onAuthSuccess={handleAuthSuccess} />;
  }

  if (activeRoom) {
    return (
      <ChatScreen
        session={session}
        roomName={activeRoom.roomName}
        title={activeRoom.title}
        onBack={() => setActiveRoom(null)}
      />
    );
  }

  return (
    <LobbyScreen
      session={session}
      unreadMap={unreadMap}
      onOpenRoom={handleOpenRoom}
      onLogout={handleLogout}
    />
  );
}
