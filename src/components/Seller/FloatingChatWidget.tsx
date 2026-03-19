import { ArrowRight, MessageSquare, User, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getConversationsAPI } from '../../services/chatService';
import { connectSocket } from '../../services/socketService';

/* ─── Types (matching actual API) ── */
interface UserInfo {
  id: number;
  email: string;
  fullName: string | null;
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

/* ─── Helpers ── */
const timeAgo = (iso?: string) => {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins}p`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
};

/**
 * Floating chat icon + dropdown conversation list for the Seller side.
 * Renders a fixed-position chat bubble at bottom-right.
 */
export default function FloatingChatWidget() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);

  const token = localStorage.getItem('token') ?? '';
  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();
  const userId = user?.id ?? user?.userId;

  const fetchConversations = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await getConversationsAPI(token);
      const list = Array.isArray(data) ? data : (data.content ?? data.data ?? []);
      setConversations(list);
    } catch (e) {
      console.error('Lỗi lấy hội thoại:', e);
    } finally {
      setLoading(false);
    }
  }, [token]);

  // Load conversations when opened
  useEffect(() => {
    if (open) {
      fetchConversations();
    }
  }, [open, fetchConversations]);

  const onRefreshRef = useRef(() => {
    fetchConversations();
  });

  useEffect(() => {
    onRefreshRef.current = () => fetchConversations();
  }, [fetchConversations]);

  // Real-time updates via WebSocket (STOMP)
  useEffect(() => {
    if (!token) return;

    connectSocket(token, () => onRefreshRef.current());

    // Initial fetch
    fetchConversations();

    return () => {
      // disconnectSocket();
    };
  }, [token]);

  // Current user is seller → the "other" person is the buyer
  const getOtherName = (conv: Conversation) => {
    const other = conv.buyer?.id === userId ? conv.seller : conv.buyer;
    return other?.fullName || other?.email || 'Người dùng';
  };

  const getOtherInitial = (conv: Conversation) => {
    const name = getOtherName(conv);
    return name[0]?.toUpperCase() ?? 'U';
  };

  return (
    <>
      <style>{`
        @keyframes chatBounce { 0%,100%{transform:scale(1)} 50%{transform:scale(1.08)} }
        @keyframes chatFadeIn { from{opacity:0;transform:translateY(10px) scale(.95)} to{opacity:1;transform:none} }
        @keyframes chatPulse { 0%,100%{opacity:1} 50%{opacity:.4} }
        .chat-widget-btn:hover { transform: scale(1.1) !important; box-shadow: 0 8px 32px rgba(37,99,235,.4) !important; }
        .chat-conv-item:hover { background: #f8faff !important; }
      `}</style>

      {/* ── Floating button ── */}
      <button
        className="chat-widget-btn"
        onClick={() => setOpen(!open)}
        style={{
          position: 'fixed',
          bottom: 28,
          right: 28,
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #2563eb, #6366f1)',
          color: 'white',
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 20px rgba(37,99,235,.35)',
          zIndex: 9998,
          transition: 'transform .2s, box-shadow .2s',
        }}
      >
        {open ? <X size={22} /> : <MessageSquare size={22} />}
        {/* Badge */}
        {!open && conversations.length > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: '#ef4444',
              color: 'white',
              fontSize: 11,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid white',
            }}
          >
            {conversations.length > 9 ? '9+' : conversations.length}
          </span>
        )}
      </button>

      {/* ── Dropdown panel ── */}
      {open && (
        <div
          style={{
            position: 'fixed',
            bottom: 96,
            right: 28,
            width: 340,
            maxHeight: 460,
            background: 'white',
            borderRadius: 16,
            boxShadow: '0 12px 48px rgba(0,0,0,.15)',
            border: '1px solid #e8ecf4',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            animation: 'chatFadeIn .2s ease',
            fontFamily: "'DM Sans','Nunito',sans-serif",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 18px',
              background: 'linear-gradient(135deg, #1e3a5f, #0f172a)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MessageSquare size={18} />
              <span style={{ fontWeight: 700, fontSize: 14 }}>Tin nhắn từ Buyer</span>
            </div>
            <button
              onClick={() => navigate('/chat')}
              style={{
                background: 'rgba(255,255,255,.15)',
                border: 'none',
                borderRadius: 8,
                padding: '5px 10px',
                color: 'white',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              Xem tất cả <ArrowRight size={12} />
            </button>
          </div>

          {/* Conversation list */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loading ? (
              <div style={{ padding: 20 }}>
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      gap: 10,
                      padding: '10px 0',
                      alignItems: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        background: '#f0f0f0',
                        animation: 'chatPulse 1.4s infinite',
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          height: 10,
                          background: '#f0f0f0',
                          borderRadius: 4,
                          width: '50%',
                          marginBottom: 6,
                          animation: 'chatPulse 1.4s infinite',
                        }}
                      />
                      <div
                        style={{
                          height: 8,
                          background: '#f0f0f0',
                          borderRadius: 4,
                          width: '75%',
                          animation: 'chatPulse 1.4s infinite',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div
                style={{
                  padding: '40px 20px',
                  textAlign: 'center',
                  color: '#94a3b8',
                }}
              >
                <User size={32} color="#dde3ee" style={{ margin: '0 auto 10px' }} />
                <p style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>
                  Chưa có tin nhắn nào
                </p>
                <p style={{ fontSize: 12 }}>Khi buyer liên hệ, tin nhắn sẽ hiển thị ở đây</p>
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className="chat-conv-item"
                  onClick={() => {
                    setOpen(false);
                    navigate('/chat');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px 16px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #f1f5f9',
                    transition: 'background .15s',
                  }}
                >
                  {/* Avatar */}
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg,#64748b,#475569)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: 800,
                      color: 'white',
                      flexShrink: 0,
                    }}
                  >
                    {getOtherInitial(conv)}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 2,
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: 12.5,
                          color: '#0f172a',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {getOtherName(conv)}
                      </span>
                      <span style={{ fontSize: 10, color: '#94a3b8', flexShrink: 0 }}>
                        {timeAgo(conv.updatedAt ?? conv.createdAt)}
                      </span>
                    </div>
                    {conv.bike?.title && (
                      <p
                        style={{
                          fontSize: 11,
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
              ))
            )}
          </div>

          {/* Footer */}
          <div
            style={{
              padding: '10px 16px',
              borderTop: '1px solid #f1f5f9',
              textAlign: 'center',
            }}
          >
            <button
              onClick={() => {
                setOpen(false);
                navigate('/chat');
              }}
              style={{
                width: '100%',
                padding: '9px 0',
                background: '#eff6ff',
                color: '#2563eb',
                border: '1.5px solid #bfdbfe',
                borderRadius: 10,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'background .15s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <MessageSquare size={14} />
              Mở trang tin nhắn
            </button>
          </div>
        </div>
      )}
    </>
  );
}
