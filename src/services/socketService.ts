/**
 * Fix for "Uncaught ReferenceError: global is not defined" in Vite
 */
if (typeof (window as any).global === 'undefined') {
  (window as any).global = window;
}

import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

/**
 * Socket service using STOMP over SockJS (Standard for Spring Boot).
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
// Spring Boot WebSocket endpoint
const SOCKET_URL = `${API_BASE}/ws`;

let stompClient: Client | null = null;
let messageSubscription: StompSubscription | null = null;

export function connectSocket(token: string, onMessageReceived: (msg: any) => void) {
  console.log('📡 Starting STOMP connection attempt...');
  console.log('📡 URL:', SOCKET_URL);
  console.log('📡 Token exists:', !!token);

  if (stompClient?.connected) {
    console.log('📡 Socket already connected, skipping.');
    return stompClient;
  }

  // If there's an existing client that isn't connected, deactivate it first
  if (stompClient) {
    stompClient.deactivate();
  }

  stompClient = new Client({
    // For SockJS, we use webSocketFactory and NOT set brokerURL
    webSocketFactory: () => new SockJS(SOCKET_URL),
    connectHeaders: {
      Authorization: `Bearer ${token}`,
    },
    debug: (str) => {
      console.log('📡 STOMP:', str);
    },
    reconnectDelay: 5000,
    heartbeatIncoming: 4000,
    heartbeatOutgoing: 4000,
  });

  stompClient.onConnect = (frame) => {
    console.log('📡 STOMP Connected!', frame.headers['user-name'] || 'User');

    // Subscribe to private user queue
    console.log('📡 Subscribing to /user/queue/messages...');
    messageSubscription = stompClient!.subscribe('/user/queue/messages', (message: IMessage) => {
      console.log('📡 STOMP Message received:', message.body);
      try {
        const body = JSON.parse(message.body);
        onMessageReceived(body);
      } catch (e) {
        console.error('Lỗi parse tin nhắn socket:', e);
      }
    });
  };

  stompClient.onStompError = (frame) => {
    console.error('📡 STOMP Error:', frame.headers['message']);
    console.error('Details:', frame.body);
  };

  stompClient.onWebSocketClose = () => {
    console.log('📡 WebSocket Closed');
  };

  stompClient.activate();
  return stompClient;
}

export function disconnectSocket() {
  if (messageSubscription) {
    messageSubscription.unsubscribe();
    messageSubscription = null;
  }
  if (stompClient) {
    stompClient.deactivate();
    stompClient = null;
  }
}

export function joinConversation(conversationId: number) {
  console.log(`📡 Joining conv room: ${conversationId} (if supported)`);
}

export function leaveConversation(conversationId: number) {
  console.log(`📡 Leaving conv room: ${conversationId}`);
}
