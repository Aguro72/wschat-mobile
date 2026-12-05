import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AuthScreen from "./src/AuthScreen";
import LobbyScreen from "./src/LobbyScreen";
import ChatScreen from "./src/ChatScreen";
import { API_BASE_URL, WS_BASE_URL } from "./src/config";

const STORAGE_KEY = "wschat_session_v1";
const UNREAD_KEY = "wschat_unread_v1";

export default function App() {
  const [session, setSession] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null); // { roomName, title }
  const [unreadMap, setUnreadMap] = useState({}); // { [senderUsername]: count }
  const [booting, setBooting] = useState(true);

  const activeRoomRef = useRef(null);
  activeRoomRef.current = activeRoom;

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(UNREAD_KEY),
    ])
      .then(([rawSession, rawUnread]) => {
        if (rawSession) setSession(JSON.parse(rawSession));
        if (rawUnread) setUnreadMap(JSON.parse(rawUnread));
      })
      .finally(() => setBooting(false));
  }, []);

  // Persist unreadMap whenever it changes
  useEffect(() => {
    if (!booting) {
      AsyncStorage.setItem(UNREAD_KEY, JSON.stringify(unreadMap)).catch(() => {});
    }
  }, [unreadMap, booting]);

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

  const handleAuthSuccess = async (data) => {
    setSession(data);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  };

  const handleLogout = async () => {
    setActiveRoom(null);
    setSession(null);
    setUnreadMap({});
    await AsyncStorage.multiRemove([STORAGE_KEY, UNREAD_KEY]);
  };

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
