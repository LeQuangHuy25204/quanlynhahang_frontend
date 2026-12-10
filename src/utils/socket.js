import { io } from 'socket.io-client';

let socketInstance = null;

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
    });
  }
  return socketInstance;
};

export const joinStaffRoom = (roleCode) => {
  const socket = getSocket();
  if (socket && roleCode) {
    socket.emit('join:staff', { roleCode });
  }
};

export const joinSessionRoom = (sessionToken) => {
  const socket = getSocket();
  if (socket && sessionToken) {
    socket.emit('join:session', { sessionToken });
  }
};
