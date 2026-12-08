import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_BASE_URL } from "./config";

export default function LobbyScreen({ session, unreadMap = {}, onOpenRoom, onLogout }) {
  const [users, setUsers] = useState([]);
  const [customRoom, setCustomRoom] = useState("");
  const [recentRooms, setRecentRooms] = useState([]);
  const [loading, setLoading] = useState(true);

  const recentKey = `wschat_recent_rooms_${session.user_id}`;
  const usersKey = `wschat_users_${session.user_id}`;

  const fetchUsers = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/`);
      const data = await res.json();
      if (data.users) {
        const filtered = data.users.filter((u) => u.id !== session.user_id);
        setUsers(filtered);
        AsyncStorage.setItem(usersKey, JSON.stringify(filtered)).catch(() => {});
      }
    } catch (err) {
      console.log("Failed to load users (using cache):", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    AsyncStorage.getItem(usersKey)
      .then((raw) => {
        if (raw) {
          setUsers(JSON.parse(raw));
          setLoading(false);
        }
      })
      .catch(() => {})
      .finally(() => fetchUsers());

    AsyncStorage.getItem(recentKey)
      .then((raw) => {
        if (raw) setRecentRooms(JSON.parse(raw));
      })
      .catch(() => {});
  }, []);


  const saveRecentRoom = async (cleanRoom) => {
    const updated = [cleanRoom, ...recentRooms.filter((r) => r !== cleanRoom)].slice(0, 10);
    setRecentRooms(updated);
    await AsyncStorage.setItem(recentKey, JSON.stringify(updated)).catch(() => {});
  };

  const removeRecentRoom = async (roomToRemove) => {
    const updated = recentRooms.filter((r) => r !== roomToRemove);
    setRecentRooms(updated);
    await AsyncStorage.setItem(recentKey, JSON.stringify(updated)).catch(() => {});
  };

  const joinCustomRoom = () => {
    const clean = customRoom.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!clean) return;
    setCustomRoom("");
    saveRecentRoom(clean);
    onOpenRoom(clean, `#${clean}`);
  };

  const openSavedRoom = (room) => {
    saveRecentRoom(room);
    onOpenRoom(room, `#${room}`);
  };

  const openDm = (otherUser) => {
    const [id1, id2] = [session.user_id, otherUser.id].sort((a, b) => a - b);
    onOpenRoom(`dm_${id1}_${id2}`, `@${otherUser.username}`);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>WSchat</Text>
        <TouchableOpacity onPress={onLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>{session.username}</Text>
      <View style={[styles.joinRow, recentRooms.length === 0 && { marginBottom: 24 }]}>
        <TextInput
          style={styles.roomInput}
          placeholder="Join or create chatroom..."
          placeholderTextColor="#888"
          autoCapitalize="none"
          value={customRoom}
          onChangeText={setCustomRoom}
        />
        <TouchableOpacity style={styles.joinBtn} onPress={joinCustomRoom}>
          <Text style={styles.joinBtnText}>Join</Text>
        </TouchableOpacity>
      </View>

      {recentRooms.length > 0 && (
        <View style={styles.chipRow}>
          {recentRooms.map((room) => (
            <View key={room} style={styles.roomChip}>
              <TouchableOpacity onPress={() => openSavedRoom(room)}>
                <Text style={styles.roomChipText}>#{room}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => removeRecentRoom(room)}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
              >
                <Text style={styles.removeChipText}> ×</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={styles.dmHeader}>
        <Text style={styles.sectionTitle}>Direct Messages</Text>
        <TouchableOpacity onPress={fetchUsers}>
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#3b82f6" style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => {
            const count = unreadMap[item.username] || 0;
            return (
              <TouchableOpacity
                style={styles.userCard}
                onPress={() => openDm(item)}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {item.username[0].toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.userName}>{item.username}</Text>
                {count > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{count}</Text>
                  </View>
                ) : (
                  <Text style={styles.dmTag}>Message →</Text>
                )}
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No other users yet.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f172a", padding: 16, paddingTop: 48 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  headerTitle: { fontSize: 22, fontWeight: "bold", color: "#f8fafc" },
  logoutBtn: {
    backgroundColor: "#334155",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  logoutText: { color: "#f87171", fontWeight: "600" },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#94a3b8",
    textTransform: "uppercase",
    marginBottom: 10,
  },
  joinRow: { flexDirection: "row", marginBottom: 12 },
  roomInput: {
    flex: 1,
    backgroundColor: "#1e293b",
    color: "#f8fafc",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginRight: 8,
  },
  joinBtn: {
    backgroundColor: "#3b82f6",
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  joinBtnText: { color: "#fff", fontWeight: "bold" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: 20 },
  roomChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1e293b",
    borderWidth: 1,
    borderColor: "#334155",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    marginRight: 8,
    marginBottom: 8,
  },
  roomChipText: { color: "#60a5fa", fontWeight: "600" },
  removeChipText: { color: "#94a3b8", fontWeight: "bold", fontSize: 15, marginLeft: 4 },
  dmHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  refreshText: { color: "#60a5fa", fontSize: 13 },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1e293b",
    padding: 14,
    borderRadius: 10,
    marginBottom: 8,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#3b82f6",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: { color: "#fff", fontWeight: "bold", fontSize: 16 },
  userName: { flex: 1, color: "#f8fafc", fontSize: 16, fontWeight: "600" },
  dmTag: { color: "#94a3b8", fontSize: 13 },
  badge: {
    backgroundColor: "#ef4444",
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    justifyContent: "center",
    alignItems: "center",
  },
  badgeText: { color: "#fff", fontWeight: "bold", fontSize: 12 },
  emptyText: { color: "#64748b", textAlign: "center", marginTop: 20 },
});