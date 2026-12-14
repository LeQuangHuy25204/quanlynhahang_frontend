import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';
import { useSessionStore } from '../store/sessionStore';

let socketInstance = null;
let lastAuthenticatedToken = null;
let activeSessionToken = null;

const getSocketUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || '';
  if (apiUrl && apiUrl.startsWith('http')) {
    return apiUrl.replace(/\/api\/?$/, '');
  }
  return window.location.origin;
};

export const getSocket = () => {
  if (!socketInstance) {
    socketInstance = io(getSocketUrl(), {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      auth: (cb) => {
        const token = useAuthStore.getState().token;
        const sessionToken = activeSessionToken || useSessionStore.getState().sessionToken;
        cb({
          ...(token ? { token } : {}),
          ...(sessionToken ? { sessionToken } : {}),
        });
      },
    });

    socketInstance.on('connect', () => {
      const token = useAuthStore.getState().token;
      lastAuthenticatedToken = token || null;
      const st = activeSessionToken || useSessionStore.getState().sessionToken;
      if (st) {
        socketInstance.emit('join:session', st);
      }
    });
  }
  return socketInstance;
};

/**
 * Đồng bộ xác thực JWT cho nhân viên trên kết nối Socket.IO hiện tại.
 * Nếu socket đã kết nối với token khác hoặc ẩn danh, tự gửi sự kiện `auth:staff`
 * để server xác thực JWT và gắn đúng các phòng (role:*, staff:*, staff:all).
 */
export const syncStaffSocket = (explicitToken) => {
  const token = explicitToken ?? useAuthStore.getState().token;
  const socket = getSocket();
  if (!token) return socket;

  if (socket.connected) {
    if (lastAuthenticatedToken !== token) {
      socket.emit('auth:staff', { token }, (res) => {
        if (res?.ok) {
          lastAuthenticatedToken = token;
        }
      });
    }
  } else {
    lastAuthenticatedToken = token;
    socket.connect();
  }
  return socket;
};

/**
 * Giữ lại hàm tương thích ngược: không gửi roleCode giả mạo từ client,
 * mà xác thực bằng JWT thật đang lưu trong authStore.
 */
export const joinStaffRoom = () => syncStaffSocket();

export const joinSessionRoom = (sessionToken) => {
  if (!sessionToken || typeof sessionToken !== 'string') return null;
  activeSessionToken = sessionToken;
  const socket = getSocket();
  if (socket.connected) {
    socket.emit('join:session', sessionToken);
  } else {
    socket.connect();
  }
  return socket;
};

export const leaveSessionRoom = (sessionToken) => {
  const target = sessionToken || activeSessionToken;
  if (target && socketInstance?.connected) {
    socketInstance.emit('leave:session', target);
  }
  if (!sessionToken || activeSessionToken === sessionToken) {
    activeSessionToken = null;
  }
};

export const disconnectSocket = () => {
  lastAuthenticatedToken = null;
  activeSessionToken = null;
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
};
