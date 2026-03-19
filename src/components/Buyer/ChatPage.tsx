import { ArrowLeft, Loader2, MessageSquare, Search, Send, User } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  createConversationAPI,
  getConversationsAPI,
  getMessagesAPI,
  sendMessageAPI,
} from '../../services/chatService';
import {
  connectSocket,
  disconnectSocket,
  joinConversation,
  leaveConversation,
} from '../../services/socketService';

/* ─── Types (matching actual API response) ───────────────── */
interface UserInfo {
  id: number;
  email: string;
  fullName: string | null;
  phone?: string;
}

interface BikeInfo {
  id: number;
  title: string;
  media?: { url: string; type: string; sortOrder: number }[];
}

interface Conversation {
  id: number;
  bike: BikeInfo;
  buyer: UserInfo;
  seller: UserInfo;
  createdAt: string;
  updatedAt: string;
}

interface Message {
  id: number;
  conversation: Conversation;
  sender: UserInfo;
  content: string;
  isRead: boolean;
  createdAt: string;
}

/* ─── Helpers ────────────────────────────────────────────── */
const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

const timeAgo = (iso?: string) => {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} giờ`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} ngày`;
  return new Date(iso).toLocaleDateString('vi-VN');
};

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

/* ─── Component ──────────────────────────────────────────── */
export default function ChatPage() {
  const navigate = useNavigate();
  const { recipientId } = useParams<{ recipientId?: string }>();
  const [searchParams] = useSearchParams();
  const bikeIdParam = searchParams.get('bikeId') ? Number(searchParams.get('bikeId')) : undefined;

  const user = getUser();
  const token = localStorage.getItem('token') ?? '';
  const userId = user?.id ?? user?.userId;

  console.log('👤 ChatPage identity:', { userId, hasToken: !!token });

  /* ── State ── */
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMsg, setNewMsg] = useState('');
  const [search, setSearch] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const onMessageRef = useRef<(msg: any) => void>(() => {});

  /* ── Get the "other" person in a conversation ── */
  const getOtherUser = useCallback(
    (conv: Conversation): UserInfo => {
      if (conv.buyer?.id === userId) return conv.seller;
      return conv.buyer;
    },
    [userId]
  );

  const getOtherName = useCallback(
    (conv: Conversation) => {
      const other = getOtherUser(conv);
      return other?.fullName || other?.email || 'Người dùng';
    },
    [getOtherUser]
  );

  const getOtherInitial = useCallback(
    (conv: Conversation) => {
      const name = getOtherName(conv);
      return name[0]?.toUpperCase() ?? 'U';
    },
    [getOtherName]
  );

  /* ── Fetching logic ── */
  const fetchConversations = useCallback(async () => {
    if (!token) return [];
    setLoadingConvs(true);
    try {
      const data = await getConversationsAPI(token);
      const list = Array.isArray(data) ? data : (data.content ?? data.data ?? []);
      setConversations(list);
      return list;
    } catch {
      console.error('Lỗi lấy danh sách hội thoại');
      return [];
    } finally {
      setLoadingConvs(false);
    }
  }, [token]);

  const fetchMessages = useCallback(
    async (convId: number) => {
      if (!token) return;
      setLoadingMsgs(true);
      try {
        const data = await getMessagesAPI(convId, { page: 0, size: 50 }, token);
        const list = Array.isArray(data) ? data : (data.content ?? data.data ?? []);
        setMessages(list);
      } catch {
        console.error('Lỗi lấy tin nhắn');
      } finally {
        setLoadingMsgs(false);
      }
    },
    [token]
  );

  /* ── Effects ── */

  // Update the ref whenever dependencies change so the socket callback always has latest logic
  useEffect(() => {
    onMessageRef.current = (msg: any) => {
      console.log('📩 ChatPage received message:', msg);
      if (activeConv && msg.conversation?.id === activeConv.id) {
        console.log('✅ Matching conversation, appending message');
        setMessages((prev) => {
          if (prev.find((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      } else {
        console.log('ℹ️ Message for other conversation or no active chat');
      }
      fetchConversations();
    };
  }, [activeConv, fetchConversations]);

  // Initial load & handle recipientId from URL
  useEffect(() => {
    if (!token) {
      if (token === '') navigate('/login');
      return;
    }
    (async () => {
      const convList = await fetchConversations();

      // If we have a recipientId in URL, try to find or create that conversation
      if (recipientId) {
        const rid = Number(recipientId);
        const existing = convList.find(
          (c: Conversation) => c.buyer?.id === rid || c.seller?.id === rid
        );

        if (existing) {
          setActiveConv(existing);
          fetchMessages(existing.id);
        } else if (bikeIdParam) {
          try {
            const created = await createConversationAPI(
              { recipientId: rid, bikeId: bikeIdParam },
              token
            );
            setConversations((prev) => [created, ...prev]);
            setActiveConv(created);
            fetchMessages(created.id);
          } catch (e) {
            console.error('Lỗi tạo hội thoại:', e);
          }
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, recipientId, bikeIdParam]); // Added bikeIdParam to deps

  // WebSocket (STOMP) connection
  useEffect(() => {
    if (!token) return;
    connectSocket(token, (msg) => onMessageRef.current(msg));
    return () => disconnectSocket();
  }, [token]);

  // Handle room joining
  useEffect(() => {
    if (activeConv) {
      joinConversation(activeConv.id);
      fetchMessages(activeConv.id);
      return () => leaveConversation(activeConv.id);
    }
  }, [activeConv, fetchMessages]);

  // Auto-scroll logic
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  /* ── Handlers ── */
  const handleSelectConv = (conv: Conversation) => {
    setActiveConv(conv);
    fetchMessages(conv.id);
  };

  const handleSend = async () => {
    if (!newMsg.trim() || !activeConv || sending) return;
    setSending(true);
    try {
      const sent = await sendMessageAPI(
        {
          conversationId: activeConv.id,
          bikeId: activeConv.bike?.id ?? bikeIdParam,
          content: newMsg.trim(),
        },
        token
      );
      // Append manually for immediate feedback
      setMessages((prev) => [...prev, sent]);
      setNewMsg('');
      fetchConversations(); // Update list to show last message
    } catch (e) {
      console.error('Lỗi gửi tin nhắn:', e);
    } finally {
      setSending(false);
    }
  };

  const filteredConvs = conversations.filter((c) =>
    getOtherName(c).toLowerCase().includes(search.toLowerCase())
  );

  const shouldShowDate = (idx: number) => {
    if (idx === 0) return true;
    const prev = new Date(messages[idx - 1].createdAt).toDateString();
    const curr = new Date(messages[idx].createdAt).toDateString();
    return prev !== curr;
  };

  /* ────────────────────────────────────────────────────── */
  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#f4f6fb',
        fontFamily: "'DM Sans','Nunito',sans-serif",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes fadeIn { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }
        .chat-fade { animation: fadeIn .25s ease; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }
        .chat-pulse { animation: pulse 1.4s infinite; }
        .conv-item:hover { background: #f0f7ff !important; }
        .conv-item-active { background: #eff6ff !important; border-right: 3px solid #2563eb !important; }
        .msg-input:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.1); }
        .send-btn:hover:not(:disabled) { background: #1d4ed8 !important; }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>

      {/* ── Header ── */}
      <header
        style={{
          background: 'white',
          borderBottom: '1px solid #e8ecf4',
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexShrink: 0,
        }}
      >
        <button
          onClick={() => navigate(-1)}
          style={{
            width: 36,
            height: 36,
            borderRadius: 9,
            border: '1.5px solid #e8ecf4',
            background: 'white',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#f4f6fb')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'white')}
        >
          <ArrowLeft size={16} color="#374151" />
        </button>
        <MessageSquare size={20} color="#2563eb" />
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Tin nhắn</div>
          <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 1 }}>
            Chat trực tiếp với người mua / người bán
          </div>
        </div>
      </header>

      {/* ── Body ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* ══════ Left: Conversation List ══════ */}
        <aside
          style={{
            width: 340,
            background: 'white',
            borderRight: '1px solid #e8ecf4',
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
          }}
        >
          {/* Search */}
          <div style={{ padding: '14px 16px 10px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#f4f6fb',
                borderRadius: 10,
                padding: '9px 12px',
                border: '1.5px solid #e8ecf4',
              }}
            >
              <Search size={15} color="#94a3b8" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm hội thoại..."
                style={{
                  flex: 1,
                  border: 'none',
                  background: 'none',
                  outline: 'none',
                  fontSize: 13,
                  color: '#1e293b',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          {/* Conversation list */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loadingConvs ? (
              <div style={{ padding: 16 }}>
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="chat-pulse"
                    style={{
                      display: 'flex',
                      gap: 12,
                      padding: '12px 0',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        background: '#f0f0f0',
                        flexShrink: 0,
                        marginLeft: 4,
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          height: 12,
                          background: '#f0f0f0',
                          borderRadius: 4,
                          width: '60%',
                          marginBottom: 8,
                        }}
                      />
                      <div
                        style={{
                          height: 10,
                          background: '#f0f0f0',
                          borderRadius: 4,
                          width: '80%',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConvs.length === 0 ? (
              <div
                style={{
                  padding: '48px 24px',
                  textAlign: 'center',
                  color: '#94a3b8',
                }}
              >
                <MessageSquare size={40} color="#dde3ee" style={{ margin: '0 auto 12px' }} />
                <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                  {search ? 'Không tìm thấy hội thoại' : 'Chưa có hội thoại nào'}
                </p>
                <p style={{ fontSize: 12.5 }}>
                  {search ? 'Thử từ khóa khác' : 'Bấm "Liên hệ người bán" trên trang xe để bắt đầu'}
                </p>
              </div>
            ) : (
              filteredConvs.map((conv) => {
                const isActive = activeConv?.id === conv.id;
                const bikeImg = conv.bike?.media?.[0]?.url;
                return (
                  <div
                    key={conv.id}
                    className={`conv-item ${isActive ? 'conv-item-active' : ''}`}
                    onClick={() => handleSelectConv(conv)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '14px 16px',
                      cursor: 'pointer',
                      borderBottom: '1px solid #f1f5f9',
                      transition: 'background .15s',
                      background: isActive ? '#eff6ff' : 'white',
                    }}
                  >
                    {/* Avatar */}
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        background: isActive
                          ? 'linear-gradient(135deg,#2563eb,#6366f1)'
                          : 'linear-gradient(135deg,#64748b,#475569)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 16,
                        fontWeight: 800,
                        color: 'white',
                        flexShrink: 0,
                        overflow: 'hidden',
                      }}
                    >
                      {bikeImg ? (
                        <img
                          src={bikeImg}
                          alt=""
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        getOtherInitial(conv)
                      )}
                    </div>

                    {/* Name + bike title */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 3,
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 13.5,
                            color: '#0f172a',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {getOtherName(conv)}
                        </span>
                        <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0 }}>
                          {timeAgo(conv.updatedAt ?? conv.createdAt)}
                        </span>
                      </div>
                      {conv.bike?.title && (
                        <p
                          style={{
                            fontSize: 11.5,
                            color: '#2563eb',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            margin: 0,
                            fontWeight: 500,
                          }}
                        >
                          🚲 {conv.bike.title}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* ══════ Right: Messages Panel ══════ */}
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {!activeConv ? (
            /* ── Empty state ── */
            <div
              className="chat-fade"
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                color: '#94a3b8',
              }}
            >
              <div
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: '50%',
                  background: '#eff6ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MessageSquare size={36} color="#93c5fd" />
              </div>
              <p style={{ fontSize: 16, fontWeight: 700, color: '#475569' }}>
                Chọn một hội thoại để bắt đầu
              </p>
              <p style={{ fontSize: 13, maxWidth: 300, textAlign: 'center' }}>
                Chọn người bạn muốn nhắn tin từ danh sách bên trái, hoặc liên hệ từ trang chi tiết
                xe.
              </p>
            </div>
          ) : (
            <>
              {/* Chat header — show other user + bike info */}
              <div
                style={{
                  padding: '14px 20px',
                  background: 'white',
                  borderBottom: '1px solid #e8ecf4',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg,#2563eb,#6366f1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 15,
                    fontWeight: 800,
                    color: 'white',
                    flexShrink: 0,
                  }}
                >
                  {getOtherInitial(activeConv)}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
                    {getOtherName(activeConv)}
                  </div>
                  {activeConv.bike?.title && (
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      🚲 {activeConv.bike.title}
                    </div>
                  )}
                </div>
              </div>

              {/* Messages area */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '20px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {loadingMsgs ? (
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        border: '3px solid #e8ecf4',
                        borderTopColor: '#2563eb',
                        animation: 'spin .8s linear infinite',
                      }}
                    />
                  </div>
                ) : messages.length === 0 ? (
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#94a3b8',
                    }}
                  >
                    <User size={32} color="#dde3ee" />
                    <p
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        marginTop: 10,
                        color: '#64748b',
                      }}
                    >
                      Bắt đầu cuộc trò chuyện
                    </p>
                    <p style={{ fontSize: 12.5 }}>Gửi tin nhắn đầu tiên ngay bây giờ!</p>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const isMine = msg.sender?.id === userId;
                    return (
                      <div key={msg.id}>
                        {/* Date separator */}
                        {shouldShowDate(idx) && (
                          <div
                            style={{
                              textAlign: 'center',
                              margin: '12px 0',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11,
                                color: '#94a3b8',
                                background: '#f1f5f9',
                                padding: '4px 14px',
                                borderRadius: 20,
                                fontWeight: 500,
                              }}
                            >
                              {fmtDate(msg.createdAt)}
                            </span>
                          </div>
                        )}

                        {/* Message bubble */}
                        <div
                          className="chat-fade"
                          style={{
                            display: 'flex',
                            justifyContent: isMine ? 'flex-end' : 'flex-start',
                            marginBottom: 4,
                          }}
                        >
                          <div
                            style={{
                              maxWidth: '65%',
                              padding: '10px 14px',
                              borderRadius: isMine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                              background: isMine
                                ? 'linear-gradient(135deg,#2563eb,#3b82f6)'
                                : 'white',
                              color: isMine ? 'white' : '#1e293b',
                              fontSize: 13.5,
                              lineHeight: 1.5,
                              boxShadow: isMine
                                ? '0 2px 8px rgba(37,99,235,.2)'
                                : '0 1px 4px rgba(0,0,0,.06)',
                              border: isMine ? 'none' : '1px solid #f1f5f9',
                            }}
                          >
                            {/* Show sender name for received messages */}
                            {!isMine && (
                              <p
                                style={{
                                  margin: '0 0 4px',
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: '#2563eb',
                                }}
                              >
                                {msg.sender?.fullName || msg.sender?.email}
                              </p>
                            )}
                            <p style={{ margin: 0, wordBreak: 'break-word' }}>{msg.content}</p>
                            <p
                              style={{
                                margin: '4px 0 0',
                                fontSize: 10,
                                opacity: 0.7,
                                textAlign: 'right',
                              }}
                            >
                              {fmtTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input area */}
              <div
                style={{
                  padding: '12px 20px',
                  background: 'white',
                  borderTop: '1px solid #e8ecf4',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexShrink: 0,
                }}
              >
                <input
                  className="msg-input"
                  value={newMsg}
                  onChange={(e) => setNewMsg(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Nhập tin nhắn..."
                  style={{
                    flex: 1,
                    padding: '11px 16px',
                    border: '1.5px solid #e8ecf4',
                    borderRadius: 12,
                    fontSize: 13.5,
                    color: '#1e293b',
                    outline: 'none',
                    fontFamily: 'inherit',
                    transition: 'border .15s, box-shadow .15s',
                  }}
                />
                <button
                  className="send-btn"
                  onClick={handleSend}
                  disabled={!newMsg.trim() || sending}
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    border: 'none',
                    background: !newMsg.trim() || sending ? '#93c5fd' : '#2563eb',
                    color: 'white',
                    cursor: !newMsg.trim() || sending ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background .15s',
                    flexShrink: 0,
                  }}
                >
                  {sending ? (
                    <Loader2 size={18} style={{ animation: 'spin .8s linear infinite' }} />
                  ) : (
                    <Send size={18} />
                  )}
                </button>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
